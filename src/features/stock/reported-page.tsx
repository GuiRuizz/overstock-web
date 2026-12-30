import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { LoadError } from '@/components/load-error'
import { LoadMore } from '@/components/load-more'
import { PlacementsTable } from './placements-table'
import { useReported } from './stock'

/** Stock that a picker did not find, until an administrator corrects it (FR-19). */
export function ReportedPage() {
  const reported = useReported(true)
  const [notice, setNotice] = useState('')
  const items = reported.data?.pages.flatMap((page) => page.items)
  return (
    <div className="grid gap-5">
      <title>Não encontrados | Overstock</title>
      <Link
        to="/produtos"
        className="text-primary justify-self-start underline underline-offset-4"
      >
        Voltar para os produtos
      </Link>
      <h1>Produtos não encontrados</h1>
      <p className="max-w-[70ch]">
        Quem separava um pedido não achou estes produtos no lugar registrado, e nenhum pedido é
        enviado para lá. Confira o lugar e use “Corrigir” para informar o que há nele. Com 0
        unidades, o produto sai do lugar.
      </p>
      <p role="status" className="-my-2 min-h-6 font-medium">
        {reported.isPending ? 'Carregando…' : notice}
      </p>
      {items?.length === 0 && <p>Nenhum produto para conferir.</p>}
      {items && items.length > 0 && (
        <PlacementsTable placements={items} rows="both" onSaved={setNotice} />
      )}
      <LoadError query={reported} />
      <LoadMore query={reported} label="Carregar mais" />
    </div>
  )
}
