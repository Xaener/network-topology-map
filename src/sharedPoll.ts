import { useEffect, useState } from 'react'
import { api } from './api'

type Entry = { data: unknown; listeners: Set<(d: unknown) => void>; timer: ReturnType<typeof setInterval> | null }
const entries = new Map<string, Entry>()

/** The latest answer of `url`, read every `ms` while anything on screen uses it. Every component asking for the same
 * url shares one request (the Overview's pills and panels show the same summaries). */
export function useSharedPoll<T>(url: string, ms: number): T | null {
  const [data, setData] = useState<T | null>(() => (entries.get(url)?.data as T | undefined) ?? null)
  useEffect(() => {
    let e = entries.get(url)
    if (!e) {
      e = { data: null, listeners: new Set(), timer: null }
      entries.set(url, e)
    }
    const entry = e
    const listener = (d: unknown) => setData(d as T)
    entry.listeners.add(listener)
    if (!entry.timer) {
      const load = () =>
        api.get<T>(url).then(
          (r) => {
            entry.data = r
            entry.listeners.forEach((l) => l(r))
          },
          () => undefined,
        )
      load()
      entry.timer = setInterval(load, ms)
    }
    return () => {
      entry.listeners.delete(listener)
      if (!entry.listeners.size && entry.timer) {
        clearInterval(entry.timer)
        entry.timer = null
      }
    }
  }, [url, ms])
  return data
}
