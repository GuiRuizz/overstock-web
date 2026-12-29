import { CircleCheckIcon, CircleOffIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { errorMessage } from '@/api/error-message'
import { ErrorAlert } from '@/components/error-alert'
import { Button } from '@/components/ui/button'
import { useSession } from '@/features/session/session'
import { StatusDialog } from './status-dialog'
import { UserDialog } from './user-dialog'
import { roleLabels, type User } from './user-form'
import { useUsers } from './users'

export function UsersPage() {
  const users = useUsers()
  const [notice, setNotice] = useState('')
  const items = users.data?.pages.flatMap((page) => page.items)
  const listEnd = useRef<HTMLParagraphElement>(null)
  const loadedMore = useRef(false)

  useEffect(() => {
    // The button went away with the last page, so its focus moves to the text that replaced it.
    if (loadedMore.current && !users.hasNextPage && document.activeElement === document.body) {
      listEnd.current?.focus()
    }
  }, [users.hasNextPage])

  function loadMore() {
    if (users.isFetching) return
    loadedMore.current = true
    void users.fetchNextPage()
  }

  return (
    <div className="grid gap-5">
      <title>Usuários | Overstock</title>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Usuários</h1>
        <UserDialog trigger={<Button>Novo usuário</Button>} onSaved={setNotice} />
      </div>
      <p role="status" className="min-h-6 font-medium">
        {users.isPending ? 'Carregando usuários…' : notice}
      </p>
      {items?.length === 0 && <p>Nenhum usuário cadastrado. Use “Novo usuário” para criar o primeiro.</p>}
      {items && items.length > 0 && <UsersTable users={items} onSaved={setNotice} />}
      {users.isError && (
        <div className="grid justify-items-start gap-3">
          <ErrorAlert>{errorMessage(users.error)}</ErrorAlert>
          {!users.isFetchNextPageError && (
            <Button
              variant="outline"
              aria-disabled={users.isFetching}
              onClick={() => !users.isFetching && users.refetch()}
            >
              {users.isFetching ? 'Carregando…' : 'Tentar novamente'}
            </Button>
          )}
        </div>
      )}
      {users.hasNextPage && (
        <Button
          variant="outline"
          className="justify-self-center"
          aria-disabled={users.isFetching}
          onClick={loadMore}
        >
          {users.isFetchingNextPage ? 'Carregando…' : 'Carregar mais usuários'}
        </Button>
      )}
      <p ref={listEnd} tabIndex={-1} className="text-muted-foreground text-center">
        {users.data && users.data.pages.length > 1 && !users.hasNextPage && 'Fim da lista.'}
      </p>
    </div>
  )
}

function UsersTable({ users, onSaved }: { users: User[]; onSaved: (message: string) => void }) {
  const ownId = useSession().data?.user?.id
  return (
    <div className="bg-background overflow-x-auto rounded-sm border">
      <table className="w-full text-left">
        <caption className="sr-only">Usuários cadastrados</caption>
        <thead className="border-input text-muted-foreground border-b">
          <tr className="*:px-4 *:py-3 *:font-medium">
            <th scope="col">Nome</th>
            <th scope="col">Usuário</th>
            <th scope="col">Perfil</th>
            <th scope="col">Situação</th>
            <th scope="col">
              <span className="sr-only">Ações</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {users.map((user) => (
            <tr key={user.id} className="*:px-4 *:py-2">
              <th scope="row" className="font-medium break-words">
                {user.displayName}
                {user.id === ownId && <span className="text-muted-foreground font-normal"> (você)</span>}
              </th>
              <td className="break-all">{user.username}</td>
              <td>{roleLabels[user.role] ?? 'Outro perfil'}</td>
              <td>
                <span className="flex items-center gap-1.5">
                  {user.active ? (
                    <CircleCheckIcon aria-hidden className="size-4 text-[#1e7a46]" />
                  ) : (
                    <CircleOffIcon aria-hidden className="text-muted-foreground size-4" />
                  )}
                  {user.active ? 'Ativo' : 'Inativo'}
                </span>
              </td>
              <td className="text-right whitespace-nowrap">
                <UserDialog
                  user={user}
                  onSaved={onSaved}
                  trigger={
                    <Button variant="ghost" aria-label={`Editar ${user.displayName}`}>
                      Editar
                    </Button>
                  }
                />
                <StatusDialog user={user} isOwn={user.id === ownId} onSaved={onSaved} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
