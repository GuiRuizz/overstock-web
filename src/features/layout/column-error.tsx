import { ApiError } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import { ErrorAlert } from '@/components/error-alert'

/** The error and, when stock prevents the change, what is stored there. */
export function ColumnError({ error }: { error: unknown }) {
  const contents = (error instanceof ApiError && error.problem?.contents) || []
  return (
    <div className="grid gap-3">
      <ErrorAlert>{errorMessage(error)}</ErrorAlert>
      {contents.length > 0 && (
        <ul aria-label="Produtos guardados" className="divide-y border-y">
          {contents.map((item) => (
            <li key={`${item.locationCode} ${item.skuCode}`} className="flex gap-4 py-2">
              <span className="shrink-0 font-medium">{item.locationCode}</span>
              <span className="min-w-0 flex-1 break-words">
                {item.name} ({item.skuCode})
              </span>
              <span>
                {item.totalUnits === null ? 'Quantidade desconhecida' : `${item.totalUnits} un.`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
