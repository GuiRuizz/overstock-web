import { useSyncExternalStore } from 'react'

/** Light, dark, or the same as the system. It belongs to the browser, so it stays after signing out. */
export type Theme = 'system' | 'light' | 'dark'

const system = matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()
let chosen = read()

function read(): Theme {
  try {
    const saved = localStorage.getItem('theme')
    return saved === 'light' || saved === 'dark' ? saved : 'system'
  } catch {
    return 'system'
  }
}

const isDark = () => (chosen === 'system' ? system.matches : chosen === 'dark')

function apply() {
  document.documentElement.dataset.theme = isDark() ? 'dark' : 'light'
  listeners.forEach((listener) => listener())
}

apply()
system.addEventListener('change', apply)
// Another tab changed it.
window.addEventListener('storage', () => {
  chosen = read()
  apply()
})

export function chooseTheme(theme: Theme) {
  chosen = theme
  try {
    if (theme === 'system') localStorage.removeItem('theme')
    else localStorage.setItem('theme', theme)
  } catch {
    // It still works until the page closes.
  }
  apply()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useTheme = () => useSyncExternalStore(subscribe, () => chosen)
export const useIsDark = () => useSyncExternalStore(subscribe, isDark)
