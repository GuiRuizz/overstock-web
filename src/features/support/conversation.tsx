import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { api, problemCode, request } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import { useAttemptKey } from '@/api/use-attempt-key'
import { ErrorAlert } from '@/components/error-alert'
import { LoadError } from '@/components/load-error'
import { PhotoButton } from '@/components/photo-button'
import { Button } from '@/components/ui/button'
import { useRefreshCompanies } from '@/features/companies/companies'
import { useRefreshUnread } from './unread'
import { base64Of, photoUrl } from '@/lib/photo'

const maxLength = 2000

const sentAt = (time: string) =>
  new Date(time).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

/** The support conversation of a company. An administrator gives no ID, because the API knows theirs. */
export function Conversation({ companyId }: { companyId?: string }) {
  const queryClient = useQueryClient()
  const queryKey = ['support-messages', companyId ?? 'own']
  const messages = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam: cursor }) =>
      request(
        companyId
          ? api.GET('/companies/{companyId}/support-messages', {
              params: { path: { companyId }, query: { cursor } },
            })
          : api.GET('/support-messages', { params: { query: { cursor } } }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor,
    // shortcut: asks again now and then, use the live updates of the API when they exist.
    refetchInterval: 15_000,
  })
  const oldestFirst = messages.data?.pages.flatMap((page) => page.items).reverse()
  const newestId = oldestFirst?.at(-1)?.id

  const log = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [newestId])

  const refreshCompanies = useRefreshCompanies()
  const refreshUnread = useRefreshUnread()
  const markRead = useMutation({
    mutationFn: (lastMessageId: string) =>
      request(
        companyId
          ? api.PUT('/companies/{companyId}/support-messages/read', {
              params: { path: { companyId } },
              body: { lastMessageId },
            })
          : api.PUT('/support-messages/read', { body: { lastMessageId } }),
      ),
    // A failure only leaves the notice on, until the conversation is opened again.
    onSuccess: () => {
      refreshUnread()
      if (companyId) refreshCompanies()
    },
  }).mutate
  const newestReceived = oldestFirst?.findLast(
    (message) => message.fromSupport !== Boolean(companyId),
  )?.id
  useEffect(() => {
    if (newestReceived) markRead(newestReceived)
  }, [newestReceived, markRead])

  const id = useId()
  const [text, setText] = useState('')
  const [photo, setPhoto] = useState('')
  const [error, setError] = useState('')
  const attempt = useAttemptKey()
  const send = useMutation({
    mutationFn: (body: { body: string; photo?: string }) => {
      const header = { 'Idempotency-Key': attempt.keyFor(body) }
      return request(
        companyId
          ? api.POST('/companies/{companyId}/support-messages', {
              params: { path: { companyId }, header },
              body,
            })
          : api.POST('/support-messages', { params: { header }, body }),
      )
    },
    onSuccess: () => {
      attempt.reset()
      setText('')
      setPhoto('')
      if (companyId) refreshCompanies()
      return queryClient.invalidateQueries({ queryKey })
    },
    onError: (failure) => {
      if (problemCode(failure) === 'idempotency_key_reused') attempt.reset()
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (send.isPending) return
    send.reset()
    const body = text.trim()
    const found = !body && !photo
      ? 'Escreva a mensagem ou anexe uma foto.'
      : [...body].length > maxLength
        ? 'Use no máximo 2.000 caracteres.'
        : ''
    setError(found)
    if (found) event.currentTarget.querySelector('textarea')?.focus()
    else send.mutate({ body, ...(photo && { photo: base64Of(photo) }) })
  }

  return (
    <div className="grid gap-5">
      {messages.isPending && <p role="status">Carregando mensagens…</p>}
      {oldestFirst && (
        <div
          ref={log}
          role="log"
          aria-label="Mensagens"
          tabIndex={0}
          className="panel flex max-h-[55dvh] flex-col gap-4 overflow-y-auto p-4 sm:p-5"
        >
          {messages.hasNextPage && (
            <Button
              variant="outline"
              className="self-center"
              aria-disabled={messages.isFetching}
              onClick={() => !messages.isFetching && messages.fetchNextPage()}
            >
              {messages.isFetchingNextPage ? 'Carregando…' : 'Ver mensagens anteriores'}
            </Button>
          )}
          {oldestFirst.length === 0 && (
            <p className="text-muted-foreground">
              {companyId
                ? 'Esta empresa ainda não escreveu.'
                : 'Ainda não há mensagens. Escreva sua dúvida ou o problema que encontrou.'}
            </p>
          )}
          {oldestFirst.map((message) => {
            const own = message.fromSupport === Boolean(companyId)
            return (
              <article
                key={message.id}
                className={`max-w-[min(36rem,85%)] rounded-xl px-4 py-3 ${own ? 'bg-primary-soft self-end' : 'bg-muted self-start'}`}
              >
                <p className="text-muted-foreground text-sm">
                  <span className="text-foreground font-semibold">
                    {message.authorName}
                    {message.fromSupport && !companyId && ' (suporte)'}
                  </span>{' '}
                  <time dateTime={message.sentAt}>{sentAt(message.sentAt)}</time>
                </p>
                {message.body && <p className="break-words whitespace-pre-wrap">{message.body}</p>}
                {message.photoId && (
                  <a
                    href={photoUrl(message.photoId)}
                    target="_blank"
                    rel="noreferrer"
                    title="Abrir a foto em outra aba"
                    className="mt-2 block w-fit"
                  >
                    {/* The height is fixed so that loading a photo does not move the messages. */}
                    <img
                      src={photoUrl(message.photoId)}
                      alt={`Foto enviada por ${message.authorName}`}
                      className="h-48 max-w-full rounded-lg object-contain"
                    />
                  </a>
                )}
              </article>
            )
          })}
        </div>
      )}
      <LoadError query={messages} />
      <form noValidate onSubmit={submit} className="grid gap-3">
        <div className="grid gap-1.5">
          <label htmlFor={id} className="font-medium">
            {companyId ? 'Sua resposta' : 'Sua mensagem'}
          </label>
          <textarea
            id={id}
            rows={3}
            value={text}
            onChange={(event) => setText(event.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            className="border-input bg-background aria-invalid:border-destructive w-full rounded-lg border px-3 py-2 aria-invalid:border-2"
          />
          {error && (
            <p id={`${id}-error`} className="text-destructive text-sm font-medium">
              {error}
            </p>
          )}
        </div>
        {send.isError && <ErrorAlert>{errorMessage(send.error)}</ErrorAlert>}
        {photo && (
          <div className="flex flex-wrap items-center gap-3">
            <img src={photo} alt="Foto que será enviada" className="h-24 max-w-full rounded-lg border object-contain" />
            <Button variant="ghost" onClick={() => !send.isPending && setPhoto('')}>
              Remover foto
            </Button>
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <PhotoButton
            label={photo ? 'Trocar foto' : 'Anexar foto'}
            side={1600}
            onPhoto={(chosen) => {
              setError('')
              setPhoto(chosen)
            }}
            onError={setError}
          />
          <Button type="submit" aria-disabled={send.isPending}>
            {send.isPending ? 'Enviando…' : 'Enviar mensagem'}
          </Button>
        </div>
      </form>
    </div>
  )
}
