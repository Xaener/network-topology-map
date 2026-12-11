/**
 * The sample network the demo draws: a made-up campus (head office, warehouse and an outdoor area) with a firewall,
 * a core pair, two distribution switches, server-access switches, a GPON OLT and access switches by building.
 * Every name and address is invented; management addresses use 172.16.10.0/24.
 *
 * To draw your own network, edit the lists in this file: the map lays itself out from them.
 */
import type { CoreSwitch, Server } from '../data'
import type { Rack } from '../racks'

const ip = (n: number) => `172.16.10.${n}`

export const baseServers: Server[] = [
  {
    id: 'srv-01', name: 'HOST-A', model: 'Rack server, 2U', hostname: 'host-a.lab.example', ip: '172.16.20.11', iloIp: ip(201),
    os: 'linux', osName: 'Hypervisor', cpu: '2× 16-core', memoryGb: 512, status: 'online', gbps: 0, signal: 5, alerts: 0, stress: 0, load: [],
  },
  {
    id: 'srv-02', name: 'HOST-B', model: 'Rack server, 2U', hostname: 'host-b.lab.example', ip: '172.16.20.12', iloIp: ip(202),
    os: 'linux', osName: 'Hypervisor', cpu: '2× 16-core', memoryGb: 512, status: 'online', gbps: 0, signal: 5, alerts: 0, stress: 0, load: [],
  },
]

type Access = [id: string, name: string, model: string, where: string, ipEnd: number, uplinks: string[]]

/** Access switches, one per building or area, each on the distribution switch (or the core pair) above it. */
const ACCESS: Access[] = [
  ['sw-20', 'LOBBY-SW', '24-port PoE+', 'Main building · lobby', 20, ['sw-03']],
  ['sw-21', 'OFFICE-SW-1', '48-port PoE+', 'Main building · floor 1', 21, ['sw-03']],
  ['sw-22', 'OFFICE-SW-2', '48-port PoE+', 'Main building · floor 2', 22, ['sw-03']],
  ['sw-23', 'MEETING-SW', '24-port PoE+', 'Main building · meeting rooms', 23, ['sw-03']],
  ['sw-24', 'SECURITY-SW', '24-port PoE+', 'Gatehouse · CCTV', 24, ['sw-01', 'sw-02']],
  ['sw-25', 'KITCHEN-SW', '24-port', 'Canteen', 25, ['sw-04']],
  ['sw-26', 'WAREHOUSE-SW', '48-port PoE+', 'Warehouse', 26, ['sw-04']],
  ['sw-27', 'GYM-SW', '16-port', 'Sports hall', 27, ['sw-04']],
  ['sw-28', 'MAINT-SW', '24-port', 'Workshop', 28, ['sw-04']],
  ['sw-29', 'GARDEN-SW', '8-port PoE (outdoor)', 'Garden kiosk', 29, ['sw-01', 'sw-02']],
]

/** Switches plugged into another access switch (a cascade): drawn beside their parent. */
const CASCADES: Access[] = [
  ['sw-30', 'PRINT-ROOM-SW', '8-port', 'Main building · print room', 30, ['sw-21']],
  ['sw-31', 'DOCK-SW', '16-port PoE', 'Warehouse · loading dock', 31, ['sw-26']],
  ['sw-32', 'GATE-SW', '8-port PoE (outdoor)', 'Warehouse · vehicle gate', 32, ['sw-26']],
  ['sw-33', 'TERRACE-SW', '8-port PoE (outdoor)', 'Garden terrace', 33, ['sw-29']],
]

export const baseSwitches: CoreSwitch[] = [
  { id: 'fw-01', name: 'FW-01', model: 'Next-generation firewall', rack: 'Network rack', ip: ip(1), gbps: 2.4, signal: 6, alerts: 2, status: 'online', deviceType: 'firewall' },
  { id: 'sw-01', name: 'CORE-SW-1', model: '32× 10G/40G core', rack: 'Network rack', ip: ip(2), gbps: 3.1, signal: 6, alerts: 4, status: 'online', uplink: true, lagWith: 'sw-02', connectsTo: ['sw-03', 'sw-04'] },
  { id: 'sw-02', name: 'CORE-SW-2', model: '32× 10G/40G core', rack: 'Network rack', ip: ip(3), gbps: 2.8, signal: 6, alerts: 3, status: 'online' },
  { id: 'sw-03', name: 'DIST-SW-1', model: '24× 10G SFP+', rack: 'Main building · IDF', ip: ip(4), gbps: 1.6, signal: 5, alerts: 1, status: 'online', uplink: true },
  { id: 'sw-04', name: 'DIST-SW-2', model: '24× 10G SFP+', rack: 'Warehouse · IDF', ip: ip(5), gbps: 1.2, signal: 5, alerts: 0, status: 'online', uplink: true },
  { id: 'sw-05', name: 'WIFI-AGG-SW', model: '48-port PoE++', rack: 'Network rack', ip: ip(6), gbps: 0.9, signal: 4, alerts: 0, status: 'online' },
  { id: 'sw-10', name: 'SRV-TOR-1', model: '48× 10G top-of-rack', rack: 'Server rack', ip: ip(10), gbps: 1.9, signal: 5, alerts: 0, status: 'online', uplink: true, serverAccess: true },
  { id: 'sw-11', name: 'SRV-TOR-2', model: '48× 10G top-of-rack', rack: 'Server rack', ip: ip(11), gbps: 1.7, signal: 5, alerts: 0, status: 'online', uplink: true, serverAccess: true },
  { id: 'sw-12', name: 'STORAGE-SW', model: '24× 10G (iSCSI)', rack: 'Server rack', ip: ip(12), gbps: 0, signal: 0, alerts: 0, status: 'online', serverAccess: true },
  { id: 'olt-1', name: 'OLT-1', model: 'GPON OLT, 16 PON ports', rack: 'Network rack', ip: ip(15), gbps: 0.8, signal: 4, alerts: 0, status: 'online', deviceType: 'olt', uplinksTo: ['sw-01'] },
  ...[...ACCESS, ...CASCADES].map(([id, name, model, rack, end, uplinksTo]): CoreSwitch => ({
    id, name, model, rack, ip: ip(end), uplinksTo, gbps: 0.2 + ((end * 37) % 60) / 100, signal: 2 + (end % 4), alerts: (end * 7) % 9,
    status: id === 'sw-27' ? 'offline' : 'online', cascade: CASCADES.some((c) => c[0] === id),
  })),
]

/** The server rack's servers and storage are the map's Servers list; `topologyAfter` puts a card under a core switch. */
export const RACKS: Rack[] = [
  {
    id: 'server',
    name: 'Server rack',
    kind: 'server',
    units: 42,
    devices: [
      { u: 37, size: 2, label: 'HOST-A', kind: 'server', note: 'Hypervisor host · BMC 172.16.10.201', link: { type: 'server', id: 'srv-01' } },
      { u: 35, size: 2, label: 'HOST-B', kind: 'server', note: 'Hypervisor host · BMC 172.16.10.202', link: { type: 'server', id: 'srv-02' } },
      { u: 32, size: 2, label: 'BACKUP-SRV', kind: 'server', note: 'Backup server' },
      { u: 28, size: 3, label: 'SAN-01', kind: 'storage', note: 'iSCSI storage array' },
      { u: 26, size: 1, label: 'NVR-01', kind: 'nvr', note: 'CCTV recorder' },
    ],
  },
  {
    id: 'network',
    name: 'Network rack',
    kind: 'switch',
    units: 42,
    devices: [
      { u: 30, size: 1, label: 'PBX-01', kind: 'pbx', note: 'IP phone system · 172.16.10.40', topologyAfter: 'sw-05', page: '/pbx' },
    ],
  },
]
