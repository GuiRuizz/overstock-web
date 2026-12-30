import { EyeIcon, EyeOffIcon } from 'lucide-react'
import { useId, useState, type ComponentProps } from 'react'
import { Input } from './ui/input'

type Props = ComponentProps<'input'> & { label: string; hint?: string; error?: string }

/** A password gets a button that shows what was typed. */
export function Field({ label, hint, error, type, ...props }: Props) {
  const id = useId()
  const [shown, setShown] = useState(false)
  const isPassword = type === 'password'
  const Icon = shown ? EyeOffIcon : EyeIcon
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ')
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <div className="relative">
        <Input
          id={id}
          type={isPassword && shown ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          // Edge has its own button for this.
          className={isPassword ? 'pr-12 [&::-ms-reveal]:hidden' : undefined}
          {...(isPassword && { autoCapitalize: 'none', spellCheck: false })}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            aria-label={shown ? 'Ocultar senha' : 'Mostrar senha'}
            title={shown ? 'Ocultar senha' : 'Mostrar senha'}
            aria-controls={id}
            onClick={() => setShown(!shown)}
            className="text-muted-foreground hover:text-foreground absolute inset-y-0 right-0 grid w-11 place-items-center rounded-lg -outline-offset-2!"
          >
            <Icon aria-hidden className="size-5" />
          </button>
        )}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="text-muted-foreground text-sm">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-destructive text-sm font-medium">
          {error}
        </p>
      )}
    </div>
  )
}
