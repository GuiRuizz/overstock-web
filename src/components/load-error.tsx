import { errorMessage } from '@/api/error-message'
import { ErrorAlert } from './error-alert'
import { Button } from './ui/button'

type Query = {
  isError: boolean
  error: unknown
  isFetching: boolean
  refetch: () => unknown
  /** The button that loads more is itself the way to try again. */
  isFetchNextPageError?: boolean
}

export function LoadError({ query }: { query: Query }) {
  if (!query.isError) return null
  return (
    <div className="grid justify-items-start gap-3">
      <ErrorAlert>{errorMessage(query.error)}</ErrorAlert>
      {!query.isFetchNextPageError && (
        <Button
          variant="outline"
          aria-disabled={query.isFetching}
          onClick={() => !query.isFetching && query.refetch()}
        >
          {query.isFetching ? 'Carregando…' : 'Tentar novamente'}
        </Button>
      )}
    </div>
  )
}
