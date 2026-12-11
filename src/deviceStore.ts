import { useSyncExternalStore } from 'react'
import { baseServers, baseSwitches } from './data'

/** The device inventory. In the demo it is the sample network (demo/network.ts) and never changes. */
const snapshot = { servers: baseServers, coreSwitches: baseSwitches, status: 'ready' as const }

export function useDevices() {
  return useSyncExternalStore(() => () => undefined, () => snapshot)
}

/** Reload the inventory (a real backend would re-fetch it here). */
export async function loadDevices() {}
