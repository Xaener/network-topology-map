/** The racks and what is mounted in each.
 *
 * A rack is `units` U tall; U 1 is at the bottom, as printed on the rails. A device sits at `u` (its lowest U) and is
 * `size` U tall. `link` makes it clickable: it opens that device's details. `rear` devices are mounted at the back of the rack, facing backwards. */
export type RackDeviceKind =
  | 'server'
  | 'storage'
  | 'switch'
  | 'firewall'
  | 'olt'
  | 'patch'
  | 'manager'
  | 'encoder'
  | 'nvr'
  | 'ups'
  | 'battery'
  | 'shelf'
  | 'monitor'
  | 'pbx'
  | 'other'

export type RackDevice = {
  u: number
  size: number
  label: string
  kind: RackDeviceKind
  /** Model or a short note, shown in the list beside the rack. */
  note?: string
  rear?: boolean
  link?: { type: 'switch' | 'server'; id: string }
  /** Shown on the topology as its own card in the core column, right below this switch's card (a place on the map,
   * not a cable; several are shown in the order they are listed). */
  topologyAfter?: string
  /** The switch and ports it is cabled to, when known but not seen live: the topology draws the wire. */
  cabledTo?: { switch: string; ports: string }
  /** A portal page that shows this device. */
  page?: string
}

export type Rack = {
  id: string
  name: string
  kind: 'server' | 'switch' | 'ups'
  units: number
  devices: RackDevice[]
}

export const KIND_LABEL: Record<RackDeviceKind, string> = {
  server: 'Server',
  storage: 'Storage',
  switch: 'Switch',
  firewall: 'Firewall',
  olt: 'OLT',
  patch: 'Patch panel',
  manager: 'Cable manager',
  encoder: 'TV encoder',
  nvr: 'CCTV recorder',
  ups: 'UPS',
  battery: 'Battery pack',
  shelf: 'Shelf',
  monitor: 'Monitor',
  pbx: 'Phone system (PABX)',
  other: 'Other',
}

export { RACKS } from './demo/network'
