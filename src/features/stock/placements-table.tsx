import { LocationCode } from '@/components/location-code'
import { useRoomOf } from '@/features/layout/room'
import { Link } from '@tanstack/react-router'
import { ClockAlertIcon, TriangleAlertIcon } from 'lucide-react'
import { formatDateTime, useWarehouseTimeZone } from '@/features/settings/stock-settings'
import { useFeature } from '@/features/session/features'
import { CorrectDialog } from './correct-dialog'
import { MoveDialog } from './move-dialog'
import { formatBoxes, formatUnits } from './quantity'
import type { Placement } from './stock'

type Props = {
  placements: Placement[]
  /** What each row is: a location of one product, a product at one location, or both. */
  rows: 'locations' | 'products' | 'both'
  onSaved: (message: string) => void
}

const captions = {
  locations: 'Lugares onde o produto está',
  products: 'Produtos neste lugar',
  both: 'Produtos e lugares',
}

export function PlacementsTable({ placements, rows, onSaved }: Props) {
  const movesOn = useFeature('moves')
  const roomOf = useRoomOf()
  const timeZone = useWarehouseTimeZone()
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full text-left">
        <caption className="sr-only">
          {captions[rows]}
        </caption>
        <thead className="bg-muted text-muted-foreground border-b">
          <tr className="*:px-3 *:py-3 *:font-medium">
            <th scope="col">{rows === 'locations' ? 'Localização' : 'Produto'}</th>
            <th scope="col">Quantidade</th>
            <th scope="col">Visto por último</th>
            <th scope="col">
              <span className="sr-only">Ações</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {placements.map((placement) => (
            <tr key={placement.id} className="align-top *:px-3 *:py-3">
              <th scope="row" className="font-medium">
                {rows !== 'locations' && (
                  <>
                    <Link
                      to="/produtos/$skuId"
                      params={{ skuId: placement.sku.id }}
                      className="text-primary underline underline-offset-4"
                    >
                      {placement.sku.code}
                    </Link>
                    <span className="block font-normal break-words">{placement.sku.name}</span>
                  </>
                )}
                {rows !== 'products' && (
                  <Link
                    to="/localizacoes/$locationId"
                    params={{ locationId: placement.location.id }}
                    className="text-primary underline underline-offset-4"
                  >
                    <LocationCode
                      code={placement.location.code}
                      room={roomOf(placement.location.columnId)}
                    />
                  </Link>
                )}
              </th>
              <td>
                <Quantity placement={placement} timeZone={timeZone} />
              </td>
              <td>
                {formatDateTime(placement.lastSeenAt, timeZone)}
                {placement.possiblyOutdated && (
                  <span className="flex items-center gap-1.5 font-medium">
                    <ClockAlertIcon aria-hidden className="size-4 shrink-0" />
                    Possivelmente desatualizado
                  </span>
                )}
                {placement.reportedMissingAt && (
                  <span className="text-destructive flex items-center gap-1.5 font-medium">
                    <TriangleAlertIcon aria-hidden className="size-4 shrink-0" />
                    Não encontrado em {formatDateTime(placement.reportedMissingAt, timeZone)}
                  </span>
                )}
              </td>
              <td className="py-1! text-right whitespace-nowrap">
                {movesOn && <MoveDialog placement={placement} onSaved={onSaved} />}
                <CorrectDialog placement={placement} onSaved={onSaved} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Quantity({ placement, timeZone }: { placement: Placement; timeZone: string }) {
  const { quantity, quantityRecordedAt, reservedUnits } = placement
  if (!quantity) return 'Desconhecida'
  const boxes = formatBoxes(quantity)
  return (
    <>
      <span className="font-medium">{formatUnits(quantity.totalUnits)}</span>
      {boxes && <span className="block">{boxes}</span>}
      {reservedUnits > 0 && (
        <span className="block">{formatUnits(reservedUnits)} em reserva para pedidos</span>
      )}
      {quantityRecordedAt && (
        <span className="text-muted-foreground block text-sm">
          Registrada em {formatDateTime(quantityRecordedAt, timeZone)}
        </span>
      )}
    </>
  )
}
