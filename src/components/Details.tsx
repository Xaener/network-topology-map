import { useEffect } from 'react'
import { baseSwitches } from '../data'
import { RACKS } from '../racks'
import { formatUptime, mbps, SOURCE_LABEL, useLiveNetwork } from '../liveStore'
import { switchState, SWITCH_STATE_LABEL } from '../switchHealth'
import { useServersLive } from '../serverIlo'
import { usePbxSummary } from '../pabx'
import { navigate } from '../useHashRoute'

const close = () => navigate('/')
type Row = [label: string, value: string | number | null | undefined]

/** The drawer a click on a map card opens: what the demo knows about that device. */
export default function Details({ route }: { route: string }) {
  const { devices: live, aps } = useLiveNetwork()
  const servers = useServersLive()
  const pbx = usePbxSummary()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const [, kind, rawId] = route.split('/')
  const id = decodeURIComponent(rawId ?? '')
  let title = ''
  let sub = ''
  let rows: Row[] = []

  if (kind === 'switch') {
    const sw = baseSwitches.find((s) => s.id === id)
    if (!sw) return null
    const d = live.get(id)
    const s = d?.summary
    const health = switchState(d, aps.filter((a) => a.switch_id === id))
    const parent = d?.uplink_to ? baseSwitches.find((x) => x.id === d.uplink_to)?.name : sw.uplinksTo?.map((u) => baseSwitches.find((x) => x.id === u)?.name).join(' + ')
    title = sw.name
    sub = `${sw.model} · ${sw.rack}`
    rows = [
      ['Health', `${SWITCH_STATE_LABEL[health.state]} · ${health.why}`],
      ['Management IP', sw.ip],
      ['Read through', d ? SOURCE_LABEL[d.source] : 'Not read live'],
      ['Uplink', parent ? `${parent}${d?.uplink_port_name ?? (d?.uplink_port != null ? ` port ${d.uplink_port}` : '')}` : null],
      ['Uplink load', d?.uplink_load ? `${d.uplink_load.pct}% of ${d.uplink_load.speed_mbps >= 1000 ? `${d.uplink_load.speed_mbps / 1000} G` : `${d.uplink_load.speed_mbps} M`}bps` : null],
      ['Traffic', s ? `${mbps(s.rx_bps)}bps in · ${mbps(s.tx_bps)}bps out` : null],
      ['Ports up', s ? `${s.ports_up} of ${s.ports_total}` : null],
      ['CPU / memory', s ? `${s.cpu_pct}% / ${s.mem_pct}%` : null],
      ['Temperature', s?.temp_c != null ? `${s.temp_c} °C` : null],
      ['PoE draw', s?.poe_watts != null ? `${s.poe_watts} W` : null],
      ['Uptime', s ? formatUptime(s.uptime_seconds) : null],
      ['Access points', aps.filter((a) => a.switch_id === id).map((a) => `${a.name}${a.online ? '' : ' (offline)'}`).join(', ') || null],
    ]
  } else if (kind === 'server' || kind === 'rack') {
    const dev = RACKS.flatMap((r) => r.devices).find((d) => (kind === 'server' ? d.link?.id === id : d.label === id))
    if (!dev) return null
    const srv = kind === 'server' ? servers.find((s) => s.id === id) : undefined
    title = dev.label
    sub = dev.note ?? ''
    rows = [
      ['Rack position', dev.size > 1 ? `U${dev.u + dev.size - 1}–${dev.u}` : `U${dev.u}`],
      ['Health', srv ? (srv.status === 'ok' ? 'Healthy' : srv.status === 'warn' ? 'Degraded' : srv.status) : 'Not read live'],
      ['Problem', srv?.error || null],
      ['Cables', srv?.links.map((l) => `${l.nic} → ${l.switch} ${l.port_name}`).join(', ') || null],
    ]
  } else if (kind === 'pbx') {
    title = 'PBX-01'
    sub = 'IP phone system'
    rows = [
      ['State', pbx ? (pbx.state === 'ok' ? 'Trunk registered' : pbx.state) : 'Reading…'],
      ['Phones online', pbx ? `${pbx.online} of ${pbx.total}` : null],
      ['Calls now', pbx?.calls],
      ['Cabled to', pbx?.link ? `${pbx.link.switch} ${pbx.link.port_name}` : null],
    ]
  } else return null

  return (
    <>
      <div className="drawer-scrim" onClick={close} />
      <aside className="drawer" role="dialog" aria-label={title}>
        <button className="drawer-close" onClick={close} aria-label="Close">×</button>
        <h2>{title}</h2>
        <p className="drawer-sub">{sub}</p>
        <dl>
          {rows.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <p className="drawer-note">In the full portal this opens the device's own page (ports, VLANs, history).</p>
      </aside>
    </>
  )
}
