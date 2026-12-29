import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { api, request } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import { ErrorAlert } from '@/components/error-alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import type { User } from './user-form'
import { useRefreshUsers } from './users'

const verb = (user: User) => (user.active ? 'Desativar' : 'Ativar')

/** Asks before activating or deactivating a user. */
export function StatusDialog({
  user: current,
  isOwn,
  onSaved,
}: {
  user: User
  isOwn: boolean
  onSaved: (message: string) => void
}) {
  // As it was when the dialog opened, so a refresh of the list cannot reverse the question.
  const [user, setUser] = useState<User | null>(null)
  const refreshUsers = useRefreshUsers()
  const save = useMutation({
    mutationFn: ({ id, version, active }: User) =>
      request(
        api.PATCH('/users/{userId}', {
          params: { path: { userId: id } },
          body: { version, active: !active },
        }),
      ),
    onSuccess: (saved) => {
      setUser(null)
      onSaved(`Conta de ${saved.displayName} ${saved.active ? 'ativada' : 'desativada'}.`)
    },
    onSettled: () => refreshUsers(current.id),
  })

  function changeOpen(open: boolean) {
    if (save.isPending) return
    save.reset()
    setUser(open ? current : null)
  }

  return (
    <Dialog open={user !== null} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" aria-label={`${verb(current)} ${current.displayName}`}>
          {verb(current)}
        </Button>
      </DialogTrigger>
      {user && (
        <DialogContent>
          <DialogTitle>
            {verb(user)} {user.displayName}?
          </DialogTitle>
          <DialogDescription>
            {user.active && isOwn
              ? 'Esta é a sua conta: você sairá agora e não poderá mais entrar.'
              : user.active
                ? 'As sessões abertas desta conta serão encerradas e ela não poderá mais entrar. O histórico é mantido, e você pode ativá-la de novo.'
                : 'A conta poderá entrar de novo com a senha que já tinha.'}
          </DialogDescription>
          {save.isError && <ErrorAlert>{errorMessage(save.error)}</ErrorAlert>}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancelar</Button>
            </DialogClose>
            <Button
              variant={user.active ? 'destructive' : 'default'}
              aria-disabled={save.isPending}
              onClick={() => !save.isPending && save.mutate(user)}
            >
              {save.isPending ? 'Salvando…' : verb(user)}
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  )
}
