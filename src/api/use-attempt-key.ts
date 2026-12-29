import { useRef } from 'react'

/**
 * Idempotency keys for one form. The same submission keeps its key, so a retry after a lost answer
 * does not apply it twice. Call reset once it succeeds, or when the server refuses the key.
 */
export function useAttemptKey() {
  const attempt = useRef<{ key: string; body: string } | null>(null)
  return {
    keyFor(body: object) {
      const text = JSON.stringify(body)
      if (attempt.current?.body !== text) attempt.current = { key: crypto.randomUUID(), body: text }
      return attempt.current.key
    },
    reset() {
      attempt.current = null
    },
  }
}
