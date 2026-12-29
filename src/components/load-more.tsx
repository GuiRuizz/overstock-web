import { useEffect, useRef } from 'react'
import { Button } from './ui/button'

type Query = {
  data?: { pages: unknown[] }
  hasNextPage: boolean
  isFetching: boolean
  isFetchingNextPage: boolean
  fetchNextPage: () => unknown
}

export function LoadMore({ query, label }: { query: Query; label: string }) {
  const listEnd = useRef<HTMLParagraphElement>(null)
  const loadedMore = useRef(false)

  useEffect(() => {
    // The button went away with the last page, so its focus moves to the text that replaced it.
    if (loadedMore.current && !query.hasNextPage && document.activeElement === document.body) {
      listEnd.current?.focus()
    }
  }, [query.hasNextPage])

  function loadMore() {
    if (query.isFetching) return
    loadedMore.current = true
    query.fetchNextPage()
  }

  return (
    <>
      {query.hasNextPage && (
        <Button
          variant="outline"
          className="justify-self-center"
          aria-disabled={query.isFetching}
          onClick={loadMore}
        >
          {query.isFetchingNextPage ? 'Carregando…' : label}
        </Button>
      )}
      <p ref={listEnd} tabIndex={-1} className="text-muted-foreground text-center">
        {query.data && query.data.pages.length > 1 && !query.hasNextPage && 'Fim da lista.'}
      </p>
    </>
  )
}
