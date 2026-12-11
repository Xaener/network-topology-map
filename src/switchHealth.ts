import { formatUptime, TEMP_WARN } from './liveStore'
import type { ApPlacement, LiveDevice } from './liveStore'

/** A switch's health for the maps: down, warning (hot, or an AP offline), OK, or not read live at all. */
export type SwitchState = 'down' | 'warn' | 'ok' | 'off'
export const SWITCH_STATES: SwitchState[] = ['down', 'warn', 'ok', 'off'] // worst first
export const SWITCH_STATE_LABEL: Record<SwitchState, string> = { ok: 'OK', warn: 'Warning', down: 'Down', off: 'Not monitored' }

export function switchState(live: LiveDevice | undefined, aps: ApPlacement[]): { state: SwitchState; why: string } {
  if (!live) return { state: 'off', why: 'Not read live (no SNMP or controller link)' }
  if (!live.ok) return { state: 'down', why: live.error ?? 'Not answering' }
  const s = live.summary
  if (s?.temp_c != null && s.temp_c >= TEMP_WARN) return { state: 'warn', why: `${s.temp_c}°C` }
  const offline = aps.filter((a) => !a.online)
  if (offline.length) return { state: 'warn', why: `AP offline: ${offline.map((a) => a.name).join(', ')}` }
  return { state: 'ok', why: s ? `Up ${formatUptime(s.uptime_seconds)}` : 'Answering' }
}

/** Link load bands: busy from 50%, saturated from 80% (of the link speed, the busier direction). */
export const loadBand = (pct: number | undefined) => (pct == null ? null : pct >= 80 ? 'high' : pct >= 50 ? 'mid' : null)
