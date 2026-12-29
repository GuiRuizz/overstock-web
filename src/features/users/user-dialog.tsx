import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent, type ReactElement } from 'react'
import { api, ApiError, request } from '@/api/client'
import { errorMessage, refusedFields } from '@/api/error-message'
import { useAttemptKey } from '@/api/use-attempt-key'
import { ErrorAlert } from '@/components/error-alert'
import { Field } from '@/components/field'
import { RadioOption } from '@/components/radio-option'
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
import {
  changes,
  readValues,
  roleLabels,
  validate,
  type FieldErrors,
  type User,
  type UserValues,
} from './user-form'
import { useRefreshUsers } from './users'

type Props = { user?: User; trigger: ReactElement; onSaved: (message: string) => void }

/** Creates a user, or edits the given one. */
export function UserDialog({ user: current, trigger, onSaved }: Props) {
  // The user as it was when the dialog opened: a refresh of the list must not change its version.
  const [opened, setOpened] = useState<{ user?: User } | null>(null)
  const user = opened?.user
  const [errors, setErrors] = useState<FieldErrors>({})
  const formRef = useRef<HTMLFormElement>(null)
  const attempt = useAttemptKey()
  const refreshUsers = useRefreshUsers()

  const save = useMutation({
    gcTime: 0, // Do not keep the password in memory.
    mutationFn: (values: UserValues) =>
      user
        ? request(
            api.PATCH('/users/{userId}', {
              params: { path: { userId: user.id } },
              body: { version: user.version, ...changes(values, user) },
            }),
          )
        : request(
            api.POST('/users', {
              params: { header: { 'Idempotency-Key': attempt.keyFor(values) } },
              body: values,
            }),
          ),
    onSuccess: (saved) => {
      attempt.reset()
      save.reset()
      setOpened(null)
      onSaved(
        user ? `Alterações de ${saved.displayName} salvas.` : `Conta de ${saved.displayName} criada.`,
      )
    },
    onError: (error) => {
      const problem = error instanceof ApiError ? error.problem : undefined
      if (problem?.code === 'idempotency_key_reused') attempt.reset()
      setErrors(
        problem?.code === 'username_taken' ? { username: errorMessage(error) } : refusedFields(error),
      )
    },
    onSettled: () => refreshUsers(user?.id),
  })

  useEffect(() => {
    formRef.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus()
  }, [errors])

  function changeOpen(open: boolean) {
    if (save.isPending) return
    save.reset()
    attempt.reset()
    setErrors({})
    setOpened(open ? { user: current } : null)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (save.isPending) return
    save.reset()
    const values = readValues(event.currentTarget, user)
    const found = validate(values, user)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    if (user && Object.keys(changes(values, user)).length === 0) return changeOpen(false)
    save.mutate(values)
  }

  return (
    <Dialog open={opened !== null} onOpenChange={changeOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogTitle>{user ? `Editar ${user.displayName}` : 'Novo usuário'}</DialogTitle>
        <DialogDescription>
          {user
            ? `Usuário ${user.username}. Mudar o perfil ou a senha encerra as sessões abertas desta conta.`
            : 'Informe a senha inicial à pessoa por um meio seguro.'}
        </DialogDescription>
        <form ref={formRef} noValidate onSubmit={submit} className="grid gap-5">
          <Field
            label="Nome"
            name="displayName"
            autoComplete="off"
            defaultValue={user?.displayName}
            error={errors.displayName}
          />
          {!user && (
            <Field
              label="Usuário"
              name="username"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              hint="É o nome usado para entrar, como maria.silva. Não pode ser mudado depois."
              error={errors.username}
            />
          )}
          <fieldset>
            <legend className="mb-1.5 font-medium">Perfil</legend>
            <Role value="staff" user={user} hint="Separa pedidos, registra movimentações e faz contagens." />
            <Role value="admin" user={user} hint="Faz tudo, inclusive gerenciar usuários." />
            {errors.role && <p className="text-destructive text-sm font-medium">{errors.role}</p>}
          </fieldset>
          <Field
            label={user ? 'Nova senha' : 'Senha'}
            name="password"
            type="password"
            autoComplete="new-password"
            hint={user ? 'Deixe em branco para manter a senha atual.' : 'No mínimo 10 caracteres.'}
            error={errors.password}
          />
          {save.isError && !errors.username && <ErrorAlert>{errorMessage(save.error)}</ErrorAlert>}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancelar</Button>
            </DialogClose>
            <Button type="submit" aria-disabled={save.isPending}>
              {save.isPending ? 'Salvando…' : user ? 'Salvar alterações' : 'Cadastrar usuário'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function Role({ value, user, hint }: { value: User['role']; user?: User; hint: string }) {
  return (
    <RadioOption
      name="role"
      value={value}
      defaultChecked={value === (user?.role ?? 'staff')}
      label={roleLabels[value]!}
      hint={hint}
    />
  )
}
