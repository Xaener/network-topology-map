import { useEffect, useMemo } from 'react'
import type { CoreSwitch } from './data'
import { loadDevices, useDevices } from './deviceStore'
import { useLiveDevices } from './liveStore'
import type { LiveDevice } from './liveStore'

/** Status as shown: a live device that stops answering is offline; one that answers is up whatever the inventory says. */
export function liveStatus(status: CoreSwitch['status'], live?: LiveDevice): CoreSwitch['status'] {
  if (!live) return status
  if (!live.ok) return 'offline'
  return status === 'offline' ? 'online' : status
}

/**
 * The inventory as the network really is: live status, and each switch placed under the live switch its source says
 * it is plugged into (the UniFi controller's uplink), instead of the hand-written uplink. A switch hangs as a cascade
 * when its parent itself hangs off another switch; under a core switch it is a direct access link.
 */
export function withLive(inventory: CoreSwitch[], live: Map<string, LiveDevice>): CoreSwitch[] {
  const ids = new Set(inventory.map((s) => s.id))
  const handSet = new Map(inventory.map((s) => [s.id, s.uplinksTo]))
  // Two or more switches found on the same port of a MAC table hang off something unseen there (a switch that is not
  // live): a hand-set uplink then knows more (e.g. two switches cascaded behind one core port).
  const sharing = new Map<string, number>()
  for (const d of live.values()) {
    if (d.uplink_via === 'mac-table' && d.uplink_to) sharing.set(`${d.uplink_to}:${d.uplink_port}`, (sharing.get(`${d.uplink_to}:${d.uplink_port}`) ?? 0) + 1)
  }
  const parentOf = (id: string) => {
    const d = live.get(id)
    const p = d?.uplink_to
    if (!p || !ids.has(p) || p === id) return undefined
    if (d.uplink_via === 'mac-table' && handSet.get(id)?.length && (sharing.get(`${p}:${d.uplink_port}`) ?? 0) > 1) return undefined
    return p
  }
  const uplinks = new Map(inventory.map((s) => [s.id, parentOf(s.id) ? [parentOf(s.id)!] : s.uplinksTo]))
  // A reported loop (A under B under A) would never finish drawing: keep the inventory placement then.
  const loops = (id: string) => {
    let current = id
    for (let i = 0; i < inventory.length; i++) {
      const up = uplinks.get(current)?.[0]
      if (!up) return false
      if (up === id) return true
      current = up
    }
    return true
  }

  return inventory.map((sw) => {
    const status = liveStatus(sw.status, live.get(sw.id))
    // A live switch shows the model it reports itself (maker's naming), not the one typed into the inventory.
    const model = live.get(sw.id)?.summary?.model
    if (model) sw = { ...sw, model }
    const parent = parentOf(sw.id)
    if (!parent || loops(sw.id)) return { ...sw, status }
    // An OLT keeps its own place above the core switches whatever it is plugged into.
    return { ...sw, status, uplinksTo: [parent], cascade: !sw.deviceType && Boolean(uplinks.get(parent)?.length) }
  })
}

export function useNetworkSwitches() {
  const { servers, coreSwitches, status } = useDevices()
  const live = useLiveDevices()
  // A switch renamed on the UniFi controller is renamed in the portal by the API: reload the inventory to show it.
  const renamed = coreSwitches.some((s) => {
    const name = live.get(s.id)?.name
    return Boolean(name) && name !== s.name
  })
  useEffect(() => {
    if (renamed) loadDevices()
  }, [renamed])
  const switches = useMemo(() => withLive(coreSwitches, live), [coreSwitches, live])
  return { servers, coreSwitches: switches, status }
}
