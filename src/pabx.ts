import { useSharedPoll } from './sharedPoll'

/** The phone system's card on the map: its state, registered phones, calls now, and the switch port it is cabled to. */
export type PbxSummary = {
  state: 'ok' | 'trunk' | 'down' | 'unread' | 'off'
  error: string
  read_at: string | null
  online: number
  total: number
  trunks_down: string[]
  calls: number
  model: string
  /** The switch port its cable is on (from the switches' MAC tables), once found. */
  link: { switch_id: string; switch: string; port: number; port_name: string } | null
}

export function usePbxSummary() {
  return useSharedPoll<PbxSummary>('/api/pbx/summary', 60_000)
}
