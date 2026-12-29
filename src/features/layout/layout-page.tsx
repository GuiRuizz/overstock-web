import { useState } from 'react'
import { errorMessage } from '@/api/error-message'
import { ErrorAlert } from '@/components/error-alert'
import { Button } from '@/components/ui/button'
import { formatMetres } from '@/lib/metres'
import { ColumnDialog } from './column-dialog'
import type { Column } from './column-form'
import { FloorPlan } from './floor-plan'
import { useLayout } from './layout'
import { RemoveColumnDialog } from './remove-column-dialog'

const selectButtonId = (id: string) => `column-${id}`

export function LayoutPage() {
  const layout = useLayout()
  const [notice, setNotice] = useState('')
  const [selectedId, setSelectedId] = useState<string>()
  const columns = layout.data?.columns.toSorted((a, b) =>
    a.code.localeCompare(b.code, 'pt-BR', { numeric: true }),
  )

  function selectOnPlan(id: string) {
    setSelectedId(id)
    // Brings the row into view, with its actions next in the keyboard order.
    document.getElementById(selectButtonId(id))?.focus()
  }

  return (
    <div className="grid gap-5">
      <title>Planta | Overstock</title>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Planta do armazém</h1>
        <ColumnDialog trigger={<Button>Nova coluna</Button>} onSaved={setNotice} />
      </div>
      <p role="status" className="min-h-6 font-medium">
        {layout.isPending ? 'Carregando a planta…' : notice}
      </p>
      {layout.isError && (
        <div className="grid justify-items-start gap-3">
          <ErrorAlert>{errorMessage(layout.error)}</ErrorAlert>
          <Button
            variant="outline"
            aria-disabled={layout.isFetching}
            onClick={() => !layout.isFetching && layout.refetch()}
          >
            {layout.isFetching ? 'Carregando…' : 'Tentar novamente'}
          </Button>
        </div>
      )}
      {columns?.length === 0 && (
        <p>Nenhuma coluna cadastrada. Use “Nova coluna” para começar a planta.</p>
      )}
      {columns && columns.length > 0 && (
        <div className="grid items-start gap-6 xl:grid-cols-[2fr_3fr]">
          <div className="grid gap-2">
            <FloorPlan columns={columns} selectedId={selectedId} onSelect={selectOnPlan} />
            <p className="text-muted-foreground text-sm">
              Vista de cima: X cresce para a direita e Y para cima.
            </p>
          </div>
          <ColumnsTable
            columns={columns}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onChanged={setNotice}
          />
        </div>
      )}
    </div>
  )
}

type TableProps = {
  columns: Column[]
  selectedId?: string
  onSelect: (id: string) => void
  onChanged: (message: string) => void
}

function ColumnsTable({ columns, selectedId, onSelect, onChanged }: TableProps) {
  return (
    <div className="bg-background overflow-auto rounded-sm border xl:max-h-[70vh]">
      <table className="w-full text-left">
        <caption className="sr-only">Colunas do armazém, com medidas em metros</caption>
        <thead className="text-muted-foreground bg-background sticky top-0 shadow-[0_1px_var(--color-input)]">
          <tr className="*:px-3 *:py-3 *:font-medium">
            <th scope="col">Coluna</th>
            <th scope="col">Posição X; Y</th>
            <th scope="col">Larg. × prof. × alt.</th>
            <th scope="col">Rotação</th>
            <th scope="col">Níveis</th>
            <th scope="col">
              <span className="sr-only">Ações</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {columns.map((column) => {
            const selected = column.id === selectedId
            return (
              <tr key={column.id} className={`*:px-3 *:py-2 ${selected ? 'bg-muted' : ''}`}>
                <th scope="row">
                  <button
                    type="button"
                    id={selectButtonId(column.id)}
                    aria-pressed={selected}
                    onClick={() => onSelect(column.id)}
                    className="aria-pressed:border-beam text-primary min-h-10 scroll-mt-20 border-l-4 border-transparent px-2 font-semibold underline-offset-4 hover:underline"
                  >
                    {column.code}
                  </button>
                </th>
                <td className="whitespace-nowrap">
                  {formatMetres(column.xMm)}; {formatMetres(column.yMm)}
                </td>
                <td className="whitespace-nowrap">
                  {[column.widthMm, column.depthMm, column.heightMm].map(formatMetres).join(' × ')}
                </td>
                <td>{column.rotationDeg}°</td>
                <td>{column.levels.length}</td>
                <td className="text-right whitespace-nowrap">
                  <ColumnDialog
                    column={column}
                    onSaved={onChanged}
                    trigger={
                      <Button
                        variant="ghost"
                        className="px-2"
                        aria-label={`Editar coluna ${column.code}`}
                      >
                        Editar
                      </Button>
                    }
                  />
                  <RemoveColumnDialog column={column} onRemoved={onChanged} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
