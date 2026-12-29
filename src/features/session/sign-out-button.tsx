import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, ApiError, request } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import { ErrorAlert } from '@/components/error-alert'
import { Button } from '@/components/ui/button'
import { setSession } from './session'

export function SignOutButton() {
  const queryClient = useQueryClient()
  const logout = useMutation({
    mutationFn: () =>
      request(api.POST('/auth/logout')).catch((error: unknown) => {
        // The session had already ended, which is what the user wants.
        if (!(error instanceof ApiError && error.status === 401)) throw error
      }),
    onSuccess: () => setSession(queryClient, { user: null, expired: false }),
  })
  return (
    <>
      <Button
        variant="outline"
        className="text-foreground"
        aria-disabled={logout.isPending}
        onClick={() => !logout.isPending && logout.mutate()}
      >
        {logout.isPending ? 'Saindo…' : 'Sair'}
      </Button>
      {/* Only the server can clear the cookie, so the user must know they are still signed in. */}
      {logout.isError && (
        <div className="basis-full">
          <ErrorAlert>Sua sessão continua aberta. {errorMessage(logout.error)}</ErrorAlert>
        </div>
      )}
    </>
  )
}
