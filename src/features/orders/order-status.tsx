import { BanIcon, CircleCheckIcon, PackageIcon, PackageOpenIcon, Undo2Icon } from 'lucide-react'
import { StatusBadge } from '@/components/status-badge'
import type { OrderSummary } from './orders'

const states = {
  open: { icon: PackageIcon, tone: 'neutral', label: 'Para separar' },
  picking: { icon: PackageOpenIcon, tone: 'info', label: 'Em separação' },
  picked: { icon: CircleCheckIcon, tone: 'success', label: 'Separado' },
  cancelled: { icon: BanIcon, tone: 'neutral', label: 'Cancelado' },
} as const

export function OrderStatus({ order }: { order: OrderSummary }) {
  return (
    <span className="inline-flex flex-wrap gap-2">
      <StatusBadge {...states[order.status]} />
      {order.returnsPending && (
        <StatusBadge icon={Undo2Icon} tone="notice" label="Unidades a devolver" />
      )}
    </span>
  )
}
