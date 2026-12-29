import { Link } from '@tanstack/react-router'
import { Fragment, useMemo, useState } from 'react'
import { LoadError } from '@/components/load-error'
import { Button } from '@/components/ui/button'
import { formatMetres } from '@/lib/metres'
import { ColumnDialog } from './column-dialog'
import type { Column } from './column-form'
import { FloorEditor } from './floor-editor'
import { FloorPlan } from './floor-plan'
import { FloorSizeForm } from './floor-size-form'
import { useLayout } from './layout'
import { RemoveColumnDialog } from './remove-column-dialog'

const selectButtonId = (id: string) => `column-${id}`

export function LayoutPage() {
  const layout = useLayout()
  const [notice, setNotice] = useState('')
  const [selectedId, setSelectedId] = useState<string>()
  const [resizing, setResizing] = useState(false)
  const floor = layout.data?.floor
  const columns = useMemo(
    () =>
      layout.data?.columns.toSorted((a, b) =>
        a.code.localeCompare(b.code, 'pt-BR', { numeric: true }),
      ),
    [layout.data],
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
        <ColumnDialog trigger={<Button variant={floor ? 'outline' : 'default'}>Nova coluna</Button>} onSaved={setNotice} />
      </div>
      <p role="status" className="min-h-6 font-medium">
        {layout.isPending ? 'Carregando a planta…' : notice}
      </p>
      <LoadError query={layout} />
      {layout.data && (!floor || resizing) && (
        <FloorSizeForm
          floor={floor ?? null}
          onSaved={() => {
            setResizing(false)
            setNotice('Tamanho do armazém salvo.')
          }}
          onCancel={floor ? () => setResizing(false) : undefined}
        />
      )}
      {columns && floor && (
        <FloorEditor
          floor={floor}
          columns={columns}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onNotice={setNotice}
          onResize={() => setResizing(true)}
        />
      )}
      {columns?.length === 0 && !floor && (
        <p>Nenhuma coluna cadastrada. Use “Nova coluna” para começar a planta.</p>
      )}
      {columns && columns.length > 0 && (
        <div className={floor ? '' : 'grid items-start gap-6 xl:grid-cols-[2fr_3fr]'}>
          {!floor && (
            <div className="grid gap-2">
              <FloorPlan columns={columns} selectedId={selectedId} onSelect={selectOnPlan} />
              <p className="text-muted-foreground text-sm">
                Vista de cima: X cresce para a direita e Y para cima.
              </p>
            </div>
          )}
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
    <div className="bg-background scroll-pt-20 overflow-auto rounded-sm border xl:max-h-[70vh]">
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
              <Fragment key={column.id}>
                <tr className={`*:px-3 *:py-2 ${selected ? 'bg-muted' : ''}`}>
                  <th scope="row">
                    <button
                      type="button"
                      id={selectButtonId(column.id)}
                      aria-pressed={selected}
                      onClick={() => onSelect(column.id)}
                      className="aria-pressed:border-beam text-primary min-h-10 border-l-4 border-transparent px-2 font-semibold underline-offset-4 hover:underline"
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
                {selected && (
                  <tr className="bg-muted border-t-0!">
                    <td colSpan={6} className="px-5 pb-3">
                      <ul
                        aria-label={`Níveis da coluna ${column.code}`}
                        className="flex flex-wrap items-center gap-x-4"
                      >
                        {column.levels.map((level) => (
                          <li key={level.id}>
                            <Link
                              to="/localizacoes/$locationId"
                              params={{ locationId: level.id }}
                              className="text-primary inline-block py-2 underline underline-offset-4"
                            >
                              Ver {level.code}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
