/**
 * Simulated live data, in the shapes a monitoring backend would return (switch polls over SNMP / a Wi-Fi controller,
 * server BMC reads, the phone system). Traffic drifts with time, so the map changes as it re-polls.
 */
import type { ApPlacement, LiveDevice, LiveLink, LiveNetwork, TrafficSample } from '../liveStore'
import type { ServerLive } from '../serverIlo'
import type { PbxSummary } from '../pabx'
import type { SearchHit } from '../components/TopologySearch'
import { baseServers, baseSwitches } from './network'

type Uplink = { parent: string; port: number | string; local: number; speed: number; base: number; via: LiveDevice['uplink_via'] }

/** Where each switch is plugged in, as the live sources report it. `base` is its usual load in % of the link speed. */
const UPLINKS: Record<string, Uplink> = {
  'sw-20': { parent: 'sw-03', port: 1, local: 25, speed: 10_000, base: 18, via: 'snmp-lldp' },
  'sw-21': { parent: 'sw-03', port: 2, local: 49, speed: 10_000, base: 41, via: 'snmp-lldp' },
  'sw-22': { parent: 'sw-03', port: 3, local: 49, speed: 10_000, base: 63, via: 'snmp-lldp' },
  'sw-23': { parent: 'sw-03', port: 4, local: 25, speed: 1_000, base: 22, via: 'controller' },
  'sw-25': { parent: 'sw-04', port: 1, local: 25, speed: 1_000, base: 12, via: 'controller' },
  'sw-26': { parent: 'sw-04', port: 'agg2', local: 49, speed: 20_000, base: 35, via: 'snmp-lldp' },
  'sw-28': { parent: 'sw-04', port: 5, local: 25, speed: 1_000, base: 84, via: 'mac-table' },
  'sw-30': { parent: 'sw-21', port: 47, local: 8, speed: 1_000, base: 6, via: 'controller' },
  'sw-31': { parent: 'sw-26', port: 45, local: 16, speed: 1_000, base: 28, via: 'controller' },
  'sw-32': { parent: 'sw-26', port: 46, local: 8, speed: 1_000, base: 9, via: 'controller' },
  'sw-33': { parent: 'sw-29', port: 8, local: 1, speed: 1_000, base: 4, via: 'controller' },
}

/** Switches the demo pretends it can't read live (no SNMP set up): drawn from the inventory only. */
const NOT_POLLED = new Set(['sw-12', 'sw-24'])
/** One switch running hot, to show a warning. */
const HOT: Record<string, number> = { 'sw-28': 74 }

/** LLDP links between two live switches that aren't uplinks above (the firewall to the cores, the TORs, the OLT). */
const LINKS: LiveLink[] = [
  { a: 'fw-01', a_port: 'port1, port2', b: 'sw-01', b_port: 'xe1, xe2' },
  { a: 'fw-01', a_port: 'port3, port4', b: 'sw-02', b_port: 'xe1, xe2' },
  { a: 'sw-10', a_port: 'xe47', b: 'sw-01', b_port: 'xe9' },
  { a: 'sw-11', a_port: 'xe47', b: 'sw-02', b_port: 'xe9' },
  { a: 'olt-1', a_port: 'uplink 1', b: 'sw-01', b_port: 'xe12' },
  { a: 'sw-05', a_port: 'xe1', b: 'sw-01', b_port: 'xe16' },
]

/** Wi-Fi access points, each on the switch port the controller reports. One is offline. */
const APS: ApPlacement[] = [
  ['AP-LOBBY-1', 'sw-20', 3], ['AP-LOBBY-2', 'sw-20', 4], ['AP-F1-EAST', 'sw-21', 5], ['AP-F1-WEST', 'sw-21', 6],
  ['AP-F2-EAST', 'sw-22', 5], ['AP-F2-WEST', 'sw-22', 6], ['AP-MEETING', 'sw-23', 2], ['AP-CANTEEN', 'sw-25', 3],
  ['AP-WH-NORTH', 'sw-26', 9], ['AP-WH-SOUTH', 'sw-26', 10], ['AP-DOCK', 'sw-31', 4], ['AP-TERRACE', 'sw-33', 2],
  ['AP-CORE-ROOM', 'sw-05', 12],
].map(([name, switch_id, port], i) => ({
  mac: `02:5a:00:00:01:${(i + 1).toString(16).padStart(2, '0')}`,
  name: name as string,
  model: i % 3 ? 'Wi-Fi 6 indoor AP' : 'Wi-Fi 6 outdoor AP',
  online: name !== 'AP-DOCK',
  switch_id: switch_id as string,
  port: port as number,
  via: 'lldp' as const,
}))

/** A few wired and wireless clients for the search box ("where is this plugged in?"). */
const CLIENTS = [
  { name: 'PRINTER-F1', detail: 'Printer · 172.16.30.21', switch_id: 'sw-30', port: 3, via_ap: null },
  { name: 'CAM-GATE-01', detail: 'IP camera · 172.16.40.31', switch_id: 'sw-32', port: 2, via_ap: null },
  { name: 'POS-CANTEEN', detail: 'Till · 172.16.30.55', switch_id: 'sw-25', port: 11, via_ap: null },
  { name: 'LAPTOP-SALES-07', detail: 'Wi-Fi client · 172.16.50.117', switch_id: 'sw-22', port: 5, via_ap: 'AP-F2-EAST' },
  { name: 'SCANNER-WH-03', detail: 'Wi-Fi client · 172.16.50.203', switch_id: 'sw-26', port: 10, via_ap: 'AP-WH-SOUTH' },
]

const started = Date.now() - 37 * 86_400_000
/** A smooth wobble per device, so loads rise and fall over a few minutes instead of jumping. */
const wobble = (seed: number, amp: number) => amp * Math.sin(Date.now() / 45_000 + seed * 1.7)
const seedOf = (id: string) => [...id].reduce((s, c) => s + c.charCodeAt(0), 0)

function device(sw: (typeof baseSwitches)[number]): LiveDevice | null {
  if (NOT_POLLED.has(sw.id)) return null
  const now = new Date().toISOString()
  const name = Object.fromEntries(baseSwitches.map((s) => [s.id, s.name]))
  if (sw.status === 'offline')
    return { id: sw.id, source: 'snmp', ok: false, polled_at: now, error: 'No answer to SNMP (timed out after 3 tries)', summary: null, uplink_to: null, uplink_port: null, uplink_local_port: null, uplink_via: null }
  const seed = seedOf(sw.id)
  const up = UPLINKS[sw.id]
  const pct = up ? Math.max(1, Math.min(99, Math.round(up.base + wobble(seed, 9)))) : null
  const speedBps = (up?.speed ?? 10_000) * 1e6
  const rx = pct !== null ? (speedBps * pct) / 100 : sw.gbps * 1e9 * (0.9 + wobble(seed, 0.1))
  const tx = rx * 0.35
  const ports = sw.model.match(/(\d+)/)?.[1] ? Number(sw.model.match(/(\d+)/)![1]) : 24
  return {
    id: sw.id,
    source: up?.via === 'controller' ? 'unifi' : 'snmp',
    ok: true,
    polled_at: now,
    error: null,
    summary: {
      sys_name: name[sw.id], model: sw.model, ports_up: Math.max(2, Math.round(ports * 0.6)), ports_total: ports, rx_bps: rx, tx_bps: tx,
      cpu_pct: 8 + (seed % 20), mem_pct: 30 + (seed % 35), temp_c: HOT[sw.id] ?? 38 + (seed % 12), poe_watts: sw.model.includes('PoE') ? 40 + (seed % 90) : null,
      ports_with_errors: seed % 7 === 0 ? 1 : 0, uptime_seconds: Math.round((Date.now() - started) / 1000) - (seed % 9) * 86_400,
      top_ports: [],
    },
    uplink_to: up?.parent ?? null,
    uplink_port: typeof up?.port === 'number' ? up.port : null,
    uplink_port_name: typeof up?.port === 'string' ? up.port : null,
    uplink_local_port: up?.local ?? null,
    uplink_via: up?.via ?? null,
    uplink_load: up && pct !== null ? { rx_bps: rx, tx_bps: tx, speed_mbps: up.speed, pct } : null,
  }
}

export function liveNetwork(): Omit<LiveNetwork, 'devices' | 'loaded'> & { devices: LiveDevice[] } {
  const devices = baseSwitches.map(device).filter((d): d is LiveDevice => d !== null)
  const traffic: TrafficSample[] = Array.from({ length: 20 }, (_, i) => ({
    at: new Date(Date.now() - (19 - i) * 60_000).toISOString(),
    rx_bps: 2.2e9 + 4e8 * Math.sin(i / 3),
    tx_bps: 7e8 + 1e8 * Math.cos(i / 4),
  }))
  return {
    devices,
    traffic,
    aps: APS,
    links: LINKS,
    unifi: { configured: true, error: null, error_since: null, aps_total: APS.length, aps_online: APS.filter((a) => a.online).length, aps_offline: APS.filter((a) => !a.online).map((a) => a.name), clients_wired: 214, clients_wireless: 386 },
  }
}

const SERVER_LINKS: Record<string, [switch_id: string, port: number, port_name: string, nic: string][]> = {
  'srv-01': [['sw-10', 1, 'xe1', 'vmnic0'], ['sw-11', 1, 'xe1', 'vmnic1']],
  'srv-02': [['sw-10', 2, 'xe2', 'vmnic0'], ['sw-11', 2, 'xe2', 'vmnic1']],
}

export function serversLive(): ServerLive[] {
  const name = Object.fromEntries(baseSwitches.map((s) => [s.id, s.name]))
  return baseServers.map((s) => ({
    id: s.id,
    name: s.name,
    status: s.id === 'srv-02' ? 'warn' : 'ok',
    read_at: new Date().toISOString(),
    error: s.id === 'srv-02' ? 'Power supply 2: redundancy lost' : '',
    links: (SERVER_LINKS[s.id] ?? []).map(([switch_id, port, port_name, nic]) => ({
      switch_id, switch: name[switch_id], port, port_name, nic, adapter: 'Dual-port 10G SFP+', speed_mbps: 10_000, up: true,
    })),
  }))
}

export function pbxSummary(): PbxSummary {
  return {
    state: 'ok', error: '', read_at: new Date().toISOString(), online: 142, total: 150, trunks_down: [], calls: 3 + Math.round(Math.abs(wobble(7, 4))),
    model: 'IP PBX', link: { switch_id: 'sw-05', switch: 'WIFI-AGG-SW', port: 24, port_name: 'port 24' },
  }
}

/** "Where is it?": switches, servers, APs and clients whose name, address or model contains the query. */
export function search(q: string): { hits: SearchHit[] } {
  const t = q.toLowerCase()
  const has = (...s: (string | null | undefined)[]) => s.some((x) => x?.toLowerCase().includes(t))
  const hits: SearchHit[] = [
    ...baseSwitches.filter((s) => has(s.name, s.ip, s.model, s.rack)).map((s): SearchHit => ({
      kind: s.deviceType === 'firewall' ? 'firewall' : 'switch', name: s.name, detail: `${s.model} · ${s.ip}`, switch_id: s.id, port: null, via_ap: null, note: s.rack,
    })),
    ...baseServers.filter((s) => has(s.name, s.ip, s.hostname)).map((s): SearchHit => ({
      kind: 'server', name: s.name, detail: `${s.model} · ${s.ip}`, switch_id: SERVER_LINKS[s.id]?.[0]?.[0] ?? null, port: SERVER_LINKS[s.id]?.[0]?.[1] ?? null, via_ap: null, note: '',
    })),
    ...APS.filter((a) => has(a.name, a.mac)).map((a): SearchHit => ({
      kind: 'ap', name: a.name, detail: `${a.model}${a.online ? '' : ' · offline'}`, switch_id: a.switch_id, port: a.port, via_ap: null, note: '',
    })),
    ...CLIENTS.filter((c) => has(c.name, c.detail)).map((c): SearchHit => ({ kind: 'client', ...c, note: '' })),
  ]
  return { hits: hits.slice(0, 12) }
}
