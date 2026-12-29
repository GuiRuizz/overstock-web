import { createMemoryHistory, RouterProvider } from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { createAppRouter } from './router'

test('shows the start page', async () => {
  render(<RouterProvider router={createAppRouter(createMemoryHistory())} />)
  expect(await screen.findByRole('heading', { name: 'Overstock' })).toBeInTheDocument()
})
