import { Link } from '@tanstack/react-router'
import { ApiError } from '@/api/client'
import { useFeature } from '@/features/session/features'

/** The way to the count that made the server answer `count_in_progress`. */
export function OpenCountLink({ error }: { error: unknown }) {
  const countId = error instanceof ApiError ? error.problem?.countId : undefined
  const countsOn = useFeature('counts')
  if (!countId || !countsOn) return null
  return (
    <Link
      to="/contagens/$countId"
      params={{ countId }}
      className="text-primary underline underline-offset-4"
    >
      Ver a contagem em andamento
    </Link>
  )
}
