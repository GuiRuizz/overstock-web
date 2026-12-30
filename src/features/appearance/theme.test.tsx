import { act, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, expect, test } from 'vitest'
import { admin, at, server } from '@/test/api-mock'
import { renderApp } from '@/test/render-app'
import { chooseTheme } from './theme'

afterEach(() => act(() => chooseTheme('system')))

test('changes the appearance and keeps the choice', async () => {
  server.use(http.get(at('/me'), () => HttpResponse.json(admin)))
  const { user } = renderApp('/configuracoes')
  expect(document.documentElement.dataset.theme).toBe('light')

  await user.click(await screen.findByRole('button', { name: 'Aparência' }))
  expect(screen.getByRole('menuitemradio', { name: 'Automático' })).toBeChecked()
  await user.click(screen.getByRole('menuitemradio', { name: 'Escuro' }))
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(localStorage.getItem('theme')).toBe('dark')

  await user.click(screen.getByRole('button', { name: 'Aparência' }))
  await user.click(screen.getByRole('menuitemradio', { name: 'Automático' }))
  expect(document.documentElement.dataset.theme).toBe('light')
  expect(localStorage).toHaveLength(0)
})

test('follows a change made in another tab', () => {
  localStorage.setItem('theme', 'dark')
  act(() => void window.dispatchEvent(new StorageEvent('storage', { key: 'theme' })))
  expect(document.documentElement.dataset.theme).toBe('dark')
})
