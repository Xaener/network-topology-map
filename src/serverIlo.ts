import { useEffect, useState } from 'react'
import { api } from './api'

/** A link speed in short form: 10G, 100M. */
export const speed = (mbps: number) => (mbps >= 1000 ? `${mbps / 1000}G` : mbps ? `${mbps}M` : '—')

export type SwitchLink = { switch_id: string; switch: string; port: number; port_name: string }
/** One of a server's network ports and the switch port its cable was found on. */
export type ServerLink = SwitchLink & { nic: string; adapter: string; speed_mbps: number; up: boolean }
/** A server as its management controller (iLO / iDRAC / IPMI) last reported it. */
export type ServerLive = {
  id: string
  name: string
  status: 'ok' | 'warn' | 'crit' | 'off' | 'down' | 'unread'
  read_at: string | null
  error: string
  links: ServerLink[]
}

const REFRESH_MS = 60_000

/** Every server with a management controller, re-read every minute. Empty until the first answer. */
export function useServersLive() {
  const [servers, setServers] = useState<ServerLive[]>([])
  useEffect(() => {
    let live = true
    const load = () => api.get<ServerLive[]>('/api/servers/live').then((r) => live && setServers(r), () => undefined)
    load()
    const t = setInterval(load, REFRESH_MS)
    return () => {
      live = false
      clearInterval(t)
    }
  }, [])
  return servers
}
