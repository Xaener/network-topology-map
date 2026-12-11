import { useSyncExternalStore } from 'react'
import { api } from './api'

export type LiveSource = 'snmp' | 'unifi'
export const SOURCE_LABEL: Record<LiveSource, string> = { snmp: 'SNMP', unifi: 'network controller' }

export type LiveSummary = {
  sys_name: string
  model: string
  ports_up: number
  ports_total: number
  rx_bps: number | null
  tx_bps: number | null
  cpu_pct: number | null
  mem_pct: number | null
  temp_c: number | null
  poe_watts: number | null
  ports_with_errors: number
  uptime_seconds: number
  top_ports: { name: string; description: string; rx_bps: number; tx_bps: number }[]
}

export type LiveDevice = {
  id: string
  /** Its portal name now (follows renames on the UniFi controller). */
  name?: string
  source: LiveSource
  ok: boolean
  polled_at: string | null
  error: string | null
  summary: LiveSummary | null
  /** Live portal switch this one is plugged into (from the UniFi controller), and the ports on each side. */
  uplink_to: string | null
  uplink_port: number | null
  /** The parent's port name when it is an aggregated link (e.g. "agg4"). */
  uplink_port_name?: string | null
  uplink_local_port: number | null
  /** How the uplink is known: the controller (LLDP) or an SNMP switch's MAC table. */
  uplink_via: 'controller' | 'snmp-lldp' | 'mac-table' | null
  /** Traffic on the uplink from this switch's side (rx = down from the parent), and the busier direction in %. */
  uplink_load?: { rx_bps: number | null; tx_bps: number | null; speed_mbps: number; pct: number } | null
}

/** Devices read live (SNMP or the UniFi controller) and whether their latest poll worked, refreshed every 30 s while mounted. */
export type TrafficSample = { at: string; rx_bps: number; tx_bps: number }
/** A UniFi access point plugged into a live switch (only those; the controller's other APs are left out). */
export type ApPlacement = { mac: string; name: string; model: string; online: boolean; switch_id: string; port: number | null; via: 'lldp' | 'mac-table' | 'ap-report' | 'manual' }
/** Two live switches cabled together, as one of them sees the other over LLDP. */
export type LiveLink = { a: string; a_port: string; b: string; b_port: string }
/** The UniFi controller: reachable or since when not, every AP it knows, and the clients connected right now. */
export type ControllerStatus = {
  configured: boolean
  error: string | null
  error_since: string | null
  aps_total: number
  aps_online: number
  aps_offline: string[]
  clients_wired: number | null
  clients_wireless: number | null
}
export type LiveNetwork = { devices: Map<string, LiveDevice>; traffic: TrafficSample[]; aps: ApPlacement[]; links: LiveLink[]; unifi: ControllerStatus | null; loaded: boolean }

// One shared poll of /api/live for every component that needs it (topology dots, overview panels).
let network: LiveNetwork = { devices: new Map(), traffic: [], aps: [], links: [], unifi: null, loaded: false }
const networkListeners = new Set<() => void>()
let networkTimer: ReturnType<typeof setTimeout> | undefined
let networkLoadedAt = 0
let networkInFlight = false
const KEEP_ON_ERROR_MS = 90_000

async function loadNetwork() {
  clearTimeout(networkTimer)
  if (networkInFlight) return
  networkInFlight = true
  try {
    const res = await api.get<{ devices: LiveDevice[]; traffic: TrafficSample[]; aps?: ApPlacement[]; links?: LiveLink[]; unifi?: ControllerStatus }>('/api/live')
    network = { devices: new Map(res.devices.map((d) => [d.id, d])), traffic: res.traffic, aps: res.aps ?? [], links: res.links ?? [], unifi: res.unifi ?? null, loaded: true }
    networkLoadedAt = Date.now()
  } catch {
    // One failed request (a dropped connection) keeps the last good data; only a backend that stays unreachable
    // clears it, so nothing is shown as live on stale data.
    if (Date.now() - networkLoadedAt > KEEP_ON_ERROR_MS) network = { devices: new Map(), traffic: [], aps: [], links: [], unifi: null, loaded: true }
  } finally {
    networkInFlight = false
  }
  networkListeners.forEach((l) => l())
  if (networkListeners.size) networkTimer = setTimeout(loadNetwork, 30_000)
}

// Module-level so its identity never changes: an inline subscribe makes React unsubscribe and resubscribe on every
// render, which restarted the poll each time (a request loop that made the live dots flicker).
function subscribeNetwork(listener: () => void) {
  networkListeners.add(listener)
  if (networkListeners.size === 1) loadNetwork() // first subscriber starts polling
  return () => {
    networkListeners.delete(listener)
    if (!networkListeners.size) clearTimeout(networkTimer) // last one stops it
  }
}

const getNetwork = () => network

/** Reload the live data now (the phone's pull-to-refresh); resolves when it has arrived. */
export async function reloadNetwork() {
  while (networkInFlight) await new Promise((r) => setTimeout(r, 100)) // a poll already on its way: wait for it, then ask again
  await loadNetwork()
}

/** When the live data last arrived (ms since 1970; 0 before the first). */
export const networkUpdatedAt = () => networkLoadedAt

/** Live devices with their latest figures plus network-wide traffic, refreshed every 30 s while anything is mounted. */
export function useLiveNetwork() {
  return useSyncExternalStore(subscribeNetwork, getNetwork)
}

export function useLiveDevices() {
  return useLiveNetwork().devices
}

/** Temperature above which a live switch is flagged (°C). */
export const TEMP_WARN = 70

/** X-axis labels for a live history: first, middle, "now". */
export function timeAxis(times: string[]) {
  if (times.length < 2) return ['', 'now']
  const fmt = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return [fmt(times[0]), fmt(times[Math.floor((times.length - 1) / 2)]), 'now']
}

export const mbps = (bps: number | null) => (bps === null ? '—' : bps >= 1e9 ? `${(bps / 1e9).toFixed(2)} G` : `${(bps / 1e6).toFixed(1)} M`)

export function formatUptime(seconds: number) {
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  return d ? `${d}d ${h}h` : `${h}h ${Math.floor((seconds % 3600) / 60)}m`
}

export function ago(iso: string, now = Date.now()) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  return s < 60 ? `${s}s ago` : `${Math.floor(s / 60)}m ago`
}
