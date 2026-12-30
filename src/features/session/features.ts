import type { components } from '@/api/schema'
import { useSession } from './session'

export type Feature = components['schemas']['Feature']

/** Hides what the superadmin turned off for this company on the web. The API refuses it too. */
export const useFeature = (feature: Feature) =>
  useSession().data?.user?.features.includes(feature) ?? false

/** The pages that belong to a feature, by the first part of their address. */
const pages: Record<string, Feature> = {
  pedidos: 'orders',
  contagens: 'counts',
  historico: 'history',
}

export const isPageOn = (features: Feature[], path: string) => {
  const feature = pages[path.split('/')[1] ?? '']
  return !feature || features.includes(feature)
}
