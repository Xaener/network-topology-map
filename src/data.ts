export type Server = {
  id: string
  name: string
  model: string
  hostname: string
  ip: string
  iloIp: string
  os: 'windows' | 'linux'
  osName: string
  cpu: string
  memoryGb: number
  status: 'online' | 'warning' | 'offline'
  gbps: number
  signal: number
  alerts: number
  stress: number
  load: { label: string; pct: number }[]
}

export type CoreSwitch = {
  id: string
  name: string
  model: string
  rack: string
  ip: string
  gbps: number
  signal: number
  alerts: number
  status: 'online' | 'warning' | 'offline'
  uplink?: boolean
  /** Server-facing switches (TOR / SAN) drawn beside the servers instead of in the core column. */
  serverAccess?: boolean
  /** Access-layer switch: uplinks to these switch ids instead of the servers; shown only on the Network Topology page. */
  uplinksTo?: string[]
  /** Peer switch this one is aggregated with (LAG / stack link). Declare on one side only. */
  lagWith?: string
  /** Other switches in the same column this one has a direct link to (drawn on the cards' right edge). */
  connectsTo?: string[]
  /** Not a plain switch: the firewall, or an OLT (GPON head-end, placed like an access switch). */
  deviceType?: 'firewall' | 'olt'
  /** Cascaded off another access switch (its single uplink); drawn beside its parent. */
  cascade?: boolean
}

export { baseServers, baseSwitches } from './demo/network'

export const isAccessSwitch = (sw: CoreSwitch) => Boolean(sw.uplinksTo)
export const isFirewall = (sw: CoreSwitch) => sw.deviceType === 'firewall'
