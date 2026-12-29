import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, request } from '@/api/client'

const layoutKey = ['layout']

export function useLayout() {
  return useQuery({ queryKey: layoutKey, queryFn: () => request(api.GET('/layout')) })
}

export function useRefreshLayout() {
  const queryClient = useQueryClient()
  return () => void queryClient.invalidateQueries({ queryKey: layoutKey })
}
