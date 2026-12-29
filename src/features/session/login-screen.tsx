import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { api, ApiError, request } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import { ErrorAlert } from '@/components/error-alert'
import { Field } from '@/components/field'
import { Logo } from '@/components/logo'
import { Button } from '@/components/ui/button'
import { setSession } from './session'
import { StockDrawing } from './stock-drawing'

export function LoginScreen({ expired }: { expired: boolean }) {
  const queryClient = useQueryClient()
  const [errors, setErrors] = useState<{ username?: string; password?: string }>({})
  const login = useMutation({
    gcTime: 0, // Do not keep the password in memory.
    mutationFn: (body: { username: string; password: string }) =>
      request(api.POST('/auth/login', { body: { ...body, client: 'web' } })),
    onSuccess: ({ user }) => setSession(queryClient, { user, expired: false }),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (login.isPending) return
    const form = event.currentTarget
    const data = new FormData(form)
    const username = String(data.get('username')).trim()
    const password = String(data.get('password'))
    setErrors({
      username: username ? undefined : 'Informe o usuário.',
      password: password ? undefined : 'Informe a senha.',
    })
    if (username && password) login.mutate({ username, password })
    else form.querySelector<HTMLInputElement>(username ? '[name=password]' : '[name=username]')?.focus()
  }

  return (
    <div className="grid min-h-dvh md:grid-cols-[1fr_minmax(24rem,2fr)] lg:grid-cols-2">
      <div className="from-button-hover to-button hidden dark:from-[#0b1424] dark:to-[#0039ab] flex-col justify-between gap-8 bg-linear-to-tr p-12 text-white md:flex">
        <p className="max-w-md text-4xl leading-tight font-extrabold tracking-tight text-balance lg:text-5xl">
          Saiba onde está cada produto.
        </p>
        <StockDrawing />
      </div>
      <title>Entrar | Overstock</title>
      <main className="bg-background flex items-center justify-center p-6 sm:p-12">
        <form noValidate onSubmit={submit} className="grid w-full max-w-sm gap-5">
          <Logo alt="" className="mb-8 h-12" />
          <div>
            <h1>Entrar no Overstock</h1>
            <p className="text-muted-foreground mt-1">Controle do estoque do armazém</p>
          </div>
          {expired && !login.isError && (
            <p role="status" className="notice">
              Sua sessão terminou. Entre novamente para continuar.
            </p>
          )}
          {login.isError && (
            <ErrorAlert>
              {login.error instanceof ApiError && login.error.status === 401
                ? 'Usuário ou senha incorretos.'
                : errorMessage(login.error)}
            </ErrorAlert>
          )}
          <Field
            label="Usuário"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            error={errors.username}
          />
          <Field
            label="Senha"
            name="password"
            type="password"
            autoComplete="current-password"
            error={errors.password}
          />
          <Button type="submit" aria-disabled={login.isPending}>
            {login.isPending ? 'Entrando…' : 'Entrar'}
          </Button>
        </form>
      </main>
    </div>
  )
}
