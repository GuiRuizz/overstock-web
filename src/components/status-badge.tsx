import type { LucideIcon } from 'lucide-react'

const tones = {
  success: 'bg-success-soft text-success',
  info: 'bg-primary-soft text-cobalt',
  notice: 'bg-notice',
  neutral: 'bg-muted text-muted-foreground',
}

type Props = { icon: LucideIcon; tone: keyof typeof tones; label: string }

export function StatusBadge({ icon: Icon, tone, label }: Props) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full py-1 pr-3 pl-2 text-sm font-semibold ${tones[tone]}`}
    >
      <Icon aria-hidden className="size-4 shrink-0" />
      {label}
    </span>
  )
}
