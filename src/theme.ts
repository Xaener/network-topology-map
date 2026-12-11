import { useSyncExternalStore } from 'react'

export type Theme = 'dark' | 'light'
const KEY = 'topology-map.theme'

// The chosen theme is a per-browser preference (localStorage); dark is the default.
function stored(): Theme {
  try {
    return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

let theme: Theme = stored()
const listeners = new Set<() => void>()

/** Set the theme on <html data-theme>, which theme.css keys its light colours off. */
export function applyTheme(next: Theme = theme) {
  theme = next
  document.documentElement.dataset.theme = next
  try {
    localStorage.setItem(KEY, next)
  } catch {
    /* storage blocked: the choice lasts until reload */
  }
  listeners.forEach((l) => l())
}

export function useTheme() {
  const current = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => theme,
  )
  return { theme: current, toggle: () => applyTheme(current === 'dark' ? 'light' : 'dark') }
}
