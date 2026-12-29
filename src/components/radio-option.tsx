import type { ComponentProps } from 'react'

type Props = ComponentProps<'input'> & { label: string; hint: string }

export function RadioOption({ label, hint, ...props }: Props) {
  return (
    <label className="flex min-h-10 items-start gap-3 py-1.5">
      <input type="radio" className="accent-primary mt-1 size-4 shrink-0" {...props} />
      <span>
        {label}
        <span className="text-muted-foreground block text-sm">{hint}</span>
      </span>
    </label>
  )
}
