import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input
      className={cn(
        'border-input bg-background aria-invalid:border-destructive min-h-10 w-full min-w-0 rounded-lg border px-3 py-2 aria-invalid:border-2',
        className,
      )}
      {...props}
    />
  )
}
