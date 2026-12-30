import { useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { api, request } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import type { components } from '@/api/schema'
import { useDialogSave } from '@/api/use-dialog-save'
import { ErrorAlert } from '@/components/error-alert'
import { FormDialog } from '@/components/form-dialog'
import { PhotoButton } from '@/components/photo-button'
import { Button } from '@/components/ui/button'
import { base64Of, photoUrl } from '@/lib/photo'
import { cn } from '@/lib/utils'
import { sessionKey } from './session'

type CurrentUser = components['schemas']['CurrentUser']

/** The photo, or the first letter of the name while there is none. */
function Circle({ src, name, className }: { src?: string; name: string; className: string }) {
  return (
    <span
      className={cn(
        'bg-primary-soft text-cobalt grid shrink-0 place-items-center overflow-hidden rounded-full border font-bold',
        className,
      )}
    >
      {src ? (
        <img src={src} alt="" className="size-full object-cover" />
      ) : (
        <span aria-hidden>{[...name][0]?.toUpperCase()}</span>
      )}
    </span>
  )
}

/** Everyone in the company sees its photo, and an administrator changes it here. */
export function CompanyPhoto({ user }: { user: CurrentUser }) {
  const { name, photoId } = user.warehouse
  const circle = <Circle src={photoId && photoUrl(photoId)} name={name} className="size-11 text-lg" />
  if (user.role === 'admin') return <PhotoDialog name={name} photoId={photoId}>{circle}</PhotoDialog>
  return (
    <span role="img" aria-label={`Foto da empresa ${name}`}>
      {circle}
    </span>
  )
}

type DialogProps = { name: string; photoId?: string; children: ReactNode }

function PhotoDialog({ name, photoId, children }: DialogProps) {
  const queryClient = useQueryClient()
  /** Undefined until something is chosen, and null to remove the photo. */
  const [chosen, setChosen] = useState<string | null>()
  const [error, setError] = useState('')
  const form = useDialogSave({
    send: ({ photo }: { photo: string | null }) =>
      request(
        photo
          ? api.PUT('/company/photo', { body: { photo: base64Of(photo) } })
          : api.DELETE('/company/photo'),
      ),
    onSaved: () => setChosen(undefined),
    refresh: () => void queryClient.invalidateQueries({ queryKey: sessionKey }),
  })
  const shown = chosen === undefined ? photoId && photoUrl(photoId) : (chosen ?? undefined)

  function choose(photo: string | null) {
    setError('')
    setChosen(photo)
  }

  return (
    <FormDialog
      open={form.open}
      onOpenChange={(open) => {
        if (!form.changeOpen(open)) return
        setChosen(undefined)
        setError('')
      }}
      trigger={
        <button type="button" aria-label="Foto da empresa" title="Foto da empresa" className="rounded-full">
          {children}
        </button>
      }
      title="Foto da empresa"
      description="Toda a equipe da empresa vê esta foto no canto da tela."
      submitLabel="Salvar foto"
      pending={form.save.isPending}
      onSubmit={(event) => {
        event.preventDefault()
        if (form.save.isPending) return
        if (chosen === undefined) setError('Escolha uma foto antes de salvar.')
        else form.save.mutate({ photo: chosen })
      }}
    >
      <div className="grid justify-items-center gap-4">
        <Circle src={shown} name={name} className="size-40 text-6xl" />
        <div className="flex flex-wrap justify-center gap-3">
          <PhotoButton label="Escolher foto" side={512} square onPhoto={choose} onError={setError} />
          {shown && (
            <Button variant="ghost" onClick={() => choose(null)}>
              Remover foto
            </Button>
          )}
        </div>
      </div>
      {(error || form.save.isError) && (
        <ErrorAlert>{error || errorMessage(form.save.error)}</ErrorAlert>
      )}
    </FormDialog>
  )
}
