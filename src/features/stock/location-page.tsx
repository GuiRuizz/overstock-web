import { getRouteApi, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { LoadError } from '@/components/load-error'
import { useRoomOf } from '@/features/layout/room'
import { useFeature } from '@/features/session/features'
import { PlacementsTable } from './placements-table'
import { useLocationContents } from './stock'

const route = getRouteApi('/localizacoes/$locationId')

export function LocationPage() {
  const { locationId } = route.useParams()
  const historyOn = useFeature('history')
  const contents = useLocationContents(locationId)
  const [notice, setNotice] = useState('')
  const placements = contents.data?.placements
  const room = useRoomOf()(contents.data?.location.columnId ?? '')
  const title = contents.data ? `Localização ${contents.data.location.code}` : 'Localização'

  return (
    <div className="grid gap-5">
      <title>{`${title} | Overstock`}</title>
      <h1>{title}</h1>
      {room && <p className="-mt-3 text-lg">{room}</p>}
      <p role="status" className="-my-2 min-h-6 font-medium">
        {contents.isPending ? 'Carregando a localização…' : notice}
      </p>
      <LoadError query={contents} />
      {placements?.length === 0 && (
        <p>
          Nenhum produto registrado aqui. Para registrar um, abra-o em{' '}
          <Link to="/produtos" className="text-primary underline underline-offset-4">
            Produtos
          </Link>
          .
        </p>
      )}
      {placements && placements.length > 0 && (
        <PlacementsTable placements={placements} rows="products" onSaved={setNotice} />
      )}
      {historyOn && placements && (
        <Link
          to="/historico"
          search={{ locationId }}
          className="text-primary justify-self-start underline underline-offset-4"
        >
          Ver histórico da localização
        </Link>
      )}
    </div>
  )
}
