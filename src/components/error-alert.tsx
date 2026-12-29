import { CircleAlertIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export function ErrorAlert({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="border-destructive text-destructive bg-background flex items-start gap-2 rounded-sm border p-3 font-medium"
    >
      <CircleAlertIcon aria-hidden className="mt-0.5 size-5 shrink-0" />
      <div>{children}</div>
    </div>
  )
}
