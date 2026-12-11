import { Fragment, useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { CoreSwitch } from '../data'
import { KIND_LABEL, RACKS } from '../racks'
import type { RackDevice } from '../racks'
import './Topology.css'
import TopologySearch from './TopologySearch'
import { tray } from '../topologyDraw'
import type { XY } from '../topologyDraw'
import type { SearchHit } from './TopologySearch'
import { useNetworkSwitches } from '../networkView'
import { mbps, SOURCE_LABEL, useLiveNetwork } from '../liveStore'
import { loadBand, switchState } from '../switchHealth'
import { downloadMap, printMap } from '../mapExport'
import type { ApPlacement, LiveDevice } from '../liveStore'
import { navigate } from '../useHashRoute'
import { HandsetIcon, ServerIcon, ShieldIcon, SwitchIcon } from './icons'
import { speed, useServersLive } from '../serverIlo'
import { usePbxSummary } from '../pabx'
import { KNOWN_LINKS } from '../cabling'
import type { PbxSummary } from '../pabx'
import type { ServerLive } from '../serverIlo'

// label: the ports at both ends in words (hover); ports: the short form drawn on a traced path; mid: where it goes.
// load: the uplink's busy band (from 50% / 80% of its speed), coloured on the map.
type Wire = { id: string; from: string; to: string; d: string; offline: boolean; label?: string; ports?: string; mid?: { x: number; y: number }; load?: 'mid' | 'high' | null }
type Lag = { id: string; a: string; b: string; d: string; label: { x: number; y: number } }
type Point = { id: string; x: number; y: number }

/** The servers and storage in the server rack (racks.ts), top to bottom: the Servers list of the map. */
type RackServer = { id: string; device: RackDevice }
const RACK_SERVERS: RackServer[] = (RACKS.find((r) => r.id === 'server')?.devices ?? [])
  .filter((d) => d.kind === 'server' || d.kind === 'storage')
  .sort((a, b) => b.u - a.u)
  .map((d) => ({ id: `rack-server-u${d.u}`, device: d }))
/** Rack devices shown as their own card below a switch in the core column (racks.ts topologyAfter). */
const PLACED: RackDevice[] = RACKS.flatMap((r) => r.devices.filter((d) => d.topologyAfter))
const placedAfter = (id: string) => PLACED.filter((d) => d.topologyAfter === id)
const placedId = (d: RackDevice) => `placed-${d.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
const LANE_STEP = 14 // px between two core switches' cable lanes

const LOOP_STEP = 7 // px further out for each card-height a loop spans, so longer loops wrap around shorter ones


/** The lane of a loop between two cards in one column, `side` -1 left or 1 right of their edge at x. */
const loopLane = (a: XY, b: XY, x: number, side: -1 | 1) => x + side * (12 + Math.round(Math.abs(b.y - a.y) / 56) * LOOP_STEP)

const isEdge = (s: CoreSwitch) => Boolean(s.uplinksTo) && !s.cascade && s.deviceType !== 'olt'

// Access points are hidden on the map unless asked for (a search still finds and shows them); kept in this browser.
const SHOW_APS_KEY = 'topology.showAps'
const loadShowAps = () => {
  try {
    return localStorage.getItem(SHOW_APS_KEY) === '1'
  } catch {
    return false
  }
}

export default function Topology({ showAccessLayer = false }: { showAccessLayer?: boolean }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const nodes = useRef(new Map<string, HTMLElement>())
  const [wires, setWires] = useState<Wire[]>([])
  const [anchors, setAnchors] = useState<Point[]>([])
  const [lags, setLags] = useState<Lag[]>([])
  const [hover, setHover] = useState<string | null>(null)
  // The search hit being shown: its switch is highlighted like a hover, and its AP tag is marked.
  const [found, setFound] = useState<SearchHit | null>(null)
  const [problemsOnly, setProblemsOnly] = useState(false)
  const [showAps, setShowAps] = useState(loadShowAps)
  const toggleAps = () =>
    setShowAps((v) => {
      try {
        localStorage.setItem(SHOW_APS_KEY, v ? '0' : '1')
      } catch {
        /* storage blocked: the choice lasts until the page is reloaded */
      }
      return !v
    })
  const [exporting, setExporting] = useState(false)
  const exportMap = async (how: (el: HTMLElement) => Promise<void>) => {
    if (!wrapRef.current) return
    setExporting(true)
    try {
      await how(wrapRef.current)
    } finally {
      setExporting(false)
    }
  }
  const focus = hover ?? found?.switch_id ?? null
  const foundAp = found?.kind === 'ap' ? found.name : found?.via_ap ?? null
  const pick = (hit: SearchHit | null) => {
    setFound(hit)
    if (hit?.switch_id) nodes.current.get(hit.switch_id)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  // Live status and live uplinks (where the UniFi controller says each switch is plugged in) over the inventory.
  const { coreSwitches } = useNetworkSwitches()
  const { devices: live, aps, links } = useLiveNetwork()
  // Servers read from their management controller (iLO / iDRAC): live state, and the switch ports their cables were found on.
  const serversLive = useServersLive()
  // The phone system (PBX) card's live state.
  const pbx = usePbxSummary()
  const serverLive = (s: RackServer) => (s.device.link?.type === 'server' ? serversLive.find((x) => x.id === s.device.link!.id) : undefined)
  // Access points on live switches, shown on the full topology page only (the overview stays compact), and there only
  // when "Show APs" is on, or the one a search found (an AP, or the AP a client is connected to).
  const apsOf = (id: string) =>
    showAccessLayer ? aps.filter((a) => a.switch_id === id && (showAps || a.name === foundAp)) : []
  const torSwitches = coreSwitches.filter((s) => s.serverAccess)
  const rightSwitches = coreSwitches.filter((s) => !s.serverAccess && !s.uplinksTo)
  // OLTs (the GPON head-ends) sit above the core switches, not among the access switches.
  const olts = coreSwitches.filter((s) => s.deviceType === 'olt')
  const edgeSwitches = showAccessLayer ? coreSwitches.filter(isEdge) : []
  const cascadesOf = (id: string) => (showAccessLayer ? coreSwitches.filter((s) => s.cascade && s.uplinksTo?.[0] === id) : [])
  const uplinkCount = (id: string) => edgeSwitches.filter((e) => e.uplinksTo!.includes(id)).length

  const register = (id: string) => (el: HTMLElement | null) => {
    if (el) nodes.current.set(id, el)
    else nodes.current.delete(id)
  }

  const measure = useCallback(() => {
    const wrap = wrapRef.current
    if (!wrap) return
    const base = wrap.getBoundingClientRect()
    const at = (id: string, side: 'left' | 'right', dy?: number, inset = 0) => {
      const r = nodes.current.get(id)?.getBoundingClientRect()
      if (!r) return null
      return {
        x: (side === 'right' ? r.right + inset : r.left - inset) - base.left,
        y: r.top - base.top + (dy ?? r.height / 2),
      }
    }

    const srvs = RACK_SERVERS
    const all = coreSwitches
    const nameOf = (id: string) => all.find((s) => s.id === id)?.name ?? id
    const short = (port: string | null) => (port ? port.replace(/^port /, '') : '?')
    // Ports of an uplink, from the child's live data (the controller or a MAC table says where it is plugged in).
    const uplinkPorts = (parentId: string, childId: string): Pick<Wire, 'label' | 'ports' | 'load'> => {
      const d = live.get(childId)
      if (!d || d.uplink_to !== parentId) return {}
      const up = d.uplink_port_name ?? (d.uplink_port != null ? `port ${d.uplink_port}` : null)
      const down = d.uplink_local_port != null ? `port ${d.uplink_local_port}` : null
      const l = d.uplink_load
      const traffic = l ? `${mbps(l.rx_bps)}bps down · ${mbps(l.tx_bps)}bps up of ${l.speed_mbps >= 1000 ? `${l.speed_mbps / 1000} G` : `${l.speed_mbps} M`}bps (${l.pct}%)` : ''
      if (!up && !down && !traffic) return {}
      const ends = up || down ? `${nameOf(parentId)} ${up ?? 'port ?'} ⇄ ${nameOf(childId)} ${down ?? 'port ?'}` : `${nameOf(parentId)} ⇄ ${nameOf(childId)}`
      return {
        label: traffic ? `${ends}\n${traffic}` : ends,
        ports: up || down ? `${short(up)} ⇄ ${short(down)}` : undefined,
        load: loadBand(l?.pct),
      }
    }
    const access = all.filter((s) => s.serverAccess)
    const edges = showAccessLayer ? all.filter(isEdge) : []
    const cascades = showAccessLayer ? all.filter((s) => s.cascade) : []

    // A live server (read from its management controller) is wired to the switch ports its cables were found on (the
    // switches' MAC tables), one wire per switch with its ports. Servers whose cables aren't found (their switch isn't
    // read) are drawn wired to the server-access switches, as they are cabled (no links to the core column). TOR/SAN switches sit above the servers in the same column, so those links loop around the left edge.
    const toAccess = srvs.flatMap((srv): Wire[] => {
      const ls = serverLive(srv)
      const cabled = ls?.links.filter((l) => nodes.current.has(l.switch_id)) ?? []
      if (ls && cabled.length) {
        const bySwitch = new Map<string, typeof cabled>()
        cabled.forEach((l) => bySwitch.set(l.switch_id, [...(bySwitch.get(l.switch_id) ?? []), l]))
        return [...bySwitch].flatMap(([swId, ends]) => {
          const rs = nodes.current.get(swId)?.getBoundingClientRect()
          const rv = nodes.current.get(srv.id)?.getBoundingClientRect()
          if (!rs || !rv) return []
          const offline = ls.status === 'down' || ls.status === 'off' || all.find((x) => x.id === swId)?.status === 'offline'
          const label = ends.map((l) => `${l.switch} ${l.port_name} ⇄ ${srv.device.label} ${l.nic}${l.speed_mbps ? ` (${speed(l.speed_mbps)})` : ''}`).join('\n')
          const ports = ends.map((l) => `${short(l.port_name)} ⇄ ${l.nic}`).join(' · ')
          if (Math.abs(rs.left - rv.left) < 40) {
            const a = at(swId, 'left', undefined, 4)!
            const b = at(srv.id, 'left', undefined, 4)!
            const lane = loopLane(a, b, Math.min(a.x, b.x), -1)
            return [{ id: `${swId}-${srv.id}`, from: swId, to: srv.id, offline, d: tray(a, b, lane), mid: { x: lane, y: (a.y + b.y) / 2 }, label, ports }]
          }
          const [l, r] = rs.left < rv.left ? [rs, rv] : [rv, rs]
          const a = { x: l.right + 4 - base.left, y: l.top - base.top + l.height / 2 }
          const b = { x: r.left - 4 - base.left, y: r.top - base.top + r.height / 2 }
          const lane = (a.x + b.x) / 2
          return [{ id: `${swId}-${srv.id}`, from: swId, to: srv.id, offline, d: tray(a, b, lane), mid: { x: lane, y: (a.y + b.y) / 2 }, label, ports }]
        })
      }
      return access.flatMap((sw) => {
        const a = at(sw.id, 'left', undefined, 4)
        const b = at(srv.id, 'left', undefined, 4)
        if (!a || !b) return []
        return [{ id: `${sw.id}-${srv.id}`, from: sw.id, to: srv.id, offline: sw.status === 'offline', d: tray(a, b, loopLane(a, b, Math.min(a.x, b.x), -1)) }]
      })
    })

    // Cable trays: each core switch's cables to the access switches leave it straight, run together up or down its own
    // lane in the gap between the columns, and turn off into each access switch: bundles instead of a fan.
    const edgeParents = [...new Set(edges.flatMap((e) => e.uplinksTo!))]
    const laneOf = new Map<string, number>()
    {
      const tops = edgeParents.map((id) => ({ id, y: nodes.current.get(id)?.getBoundingClientRect().top ?? 0 })).sort((p, q) => p.y - q.y)
      const left = Math.max(...edgeParents.map((id) => at(id, 'right', undefined, 4)?.x ?? -Infinity))
      const right = Math.min(...edges.map((e) => at(e.id, 'left')?.x ?? Infinity))
      if (Number.isFinite(left) && Number.isFinite(right) && right > left) {
        const step = Math.min(LANE_STEP, ((right - left) * 0.5) / Math.max(1, tops.length))
        tops.forEach((p, k) => laneOf.set(p.id, left + (right - left) * 0.25 + k * step))
      }
    }
    const toEdge = edges.flatMap((edge) =>
      edge.uplinksTo!.flatMap((coreId) => {
        const a = at(coreId, 'right', undefined, 4)
        const b = at(edge.id, 'left')
        if (!a || !b) return []
        const lane = laneOf.get(coreId) ?? (a.x + b.x) / 2
        const offline = edge.status === 'offline' || all.find((s) => s.id === coreId)?.status === 'offline'
        return [{
          id: `${coreId}-${edge.id}`, from: coreId, to: edge.id, offline, d: tray(a, b, lane),
          mid: { x: (lane + b.x) / 2, y: b.y }, ...uplinkPorts(coreId, edge.id),
        }]
      }),
    )

    // Direct links between cards in the same column loop out on the right edge, below the access-layer fan.
    const peerEnds: Point[] = []
    const toPeers = all.flatMap((sw) =>
      (sw.connectsTo ?? []).flatMap((peerId) => {
        const a = at(sw.id, 'right', undefined, 4)
        const src = nodes.current.get(sw.id)?.getBoundingClientRect()
        const b = at(peerId, 'right', undefined, 4)
        if (!a || !b || !src) return []
        a.y = src.top - base.top + src.height * 0.8
        peerEnds.push({ id: `${sw.id}-${peerId}-a`, ...a }, { id: `${sw.id}-${peerId}-b`, ...b })
        const offline = all.find((s) => s.id === peerId)?.status === 'offline'
        return [{ id: `${sw.id}~${peerId}`, from: sw.id, to: peerId, offline, d: tray(a, b, loopLane(a, b, Math.max(a.x, b.x), 1)) }]
      }),
    )

    // Aggregated core pair: a short double-line bracket on the cards' left edge, below/above the server wire endpoints.
    setLags(
      all.flatMap((sw) => {
        if (!sw.lagWith) return []
        const top = nodes.current.get(sw.id)?.getBoundingClientRect()
        const bottom = nodes.current.get(sw.lagWith)?.getBoundingClientRect()
        if (!top || !bottom) return []
        const [upper, lower] = top.top <= bottom.top ? [top, bottom] : [bottom, top]
        const x = Math.min(upper.left, lower.left) - base.left - 2
        const y1 = upper.top - base.top + upper.height * 0.64
        const y2 = lower.top - base.top + lower.height * 0.36
        const lane = x - 22
        return [{
          id: `${sw.id}-${sw.lagWith}`,
          a: sw.id,
          b: sw.lagWith,
          d: tray({ x, y: y1 }, { x, y: y2 }, lane),
          label: { x: lane - 8, y: (y1 + y2) / 2 },
        }]
      }),
    )

    const cascadeEnds: Point[] = []
    const toCascade = cascades.flatMap((child) => {
      const parentId = child.uplinksTo![0]
      const a = at(parentId, 'right', undefined, 3)
      const b = at(child.id, 'left', undefined, 3)
      if (!a || !b) return []
      cascadeEnds.push({ id: `${child.id}-ca`, ...a }, { id: `${child.id}-cb`, ...b })
      const offline = child.status === 'offline' || all.find((s) => s.id === parentId)?.status === 'offline'
      const lane = (a.x + b.x) / 2
      return [{
        // The port label sits in the middle of the gap, so it doesn't run into the child's card.
        id: `${parentId}>${child.id}`, from: parentId, to: child.id, offline, d: tray(a, b, lane),
        mid: { x: (a.x + b.x) / 2, y: b.y }, ...uplinkPorts(parentId, child.id),
      }]
    })

    // Live links (LLDP between two live switches) not already drawn as an uplink, a core link or the LAG: e.g.
    // a top-of-rack switch in the server-access column to a core switch.
    const drawn = new Set(
      [...toEdge, ...toPeers, ...toCascade].map((w) => [w.from, w.to].sort().join('|')).concat(all.filter((s) => s.lagWith).map((s) => [s.id, s.lagWith!].sort().join('|'))),
    )
    const linkEnds: Point[] = []
    // Live links, then the known cables (cabling.ts) where no live link joins the same two switches.
    const liveKeys = new Set(links.map((l) => [l.a, l.b].sort().join('|')))
    const known = KNOWN_LINKS.filter((k) => !liveKeys.has([k.a, k.b].sort().join('|')))
    const toLinks = [...links, ...known].flatMap((link) => {
      if (drawn.has([link.a, link.b].sort().join('|'))) return []
      const ra = nodes.current.get(link.a)?.getBoundingClientRect()
      const rb = nodes.current.get(link.b)?.getBoundingClientRect()
      if (!ra || !rb) return []
      const offline = [link.a, link.b].some((id) => all.find((s) => s.id === id)?.status === 'offline')
      const id = `${link.a}=${link.b}`
      // Several cables between the same two (the firewall to a core) come as matching lists: "agg21, agg22" and "x1, x2".
      const aPorts = link.a_port.split(', ')
      const bPorts = link.b_port.split(', ')
      // A known cable to a switch that isn't read: its port on the read side only.
      const how = 'note' in link ? `\nKnown cable: ${link.note}` : ''
      // An OLT to its set uplink switch before its ports are matched by traffic: the link, without ports.
      const ports = link.a_port && !link.b_port
        ? { label: `${nameOf(link.a)} ${link.a_port} ⇄ ${nameOf(link.b)}${how}`, ports: short(link.a_port) }
        : !link.a_port && !link.b_port
        ? { label: `${nameOf(link.a)} ⇄ ${nameOf(link.b)}\nPorts show once the uplink's traffic is matched`, ports: undefined }
        : aPorts.length > 1 && aPorts.length === bPorts.length
        ? {
            label: aPorts.map((p, i) => `${nameOf(link.a)} ${p} ⇄ ${nameOf(link.b)} ${bPorts[i]}`).join('\n'),
            ports: aPorts.map((p, i) => `${short(p)} ⇄ ${short(bPorts[i])}`).join(' · '),
          }
        : { label: `${nameOf(link.a)} ${link.a_port} ⇄ ${nameOf(link.b)} ${link.b_port}`, ports: `${short(link.a_port)} ⇄ ${short(link.b_port)}` }
      if (Math.abs(ra.left - rb.left) < 40) {
        // Same column: loop out on the right edge, like the core links.
        const a = { x: ra.right + 4 - base.left, y: ra.top - base.top + ra.height * 0.3 }
        const b = { x: rb.right + 4 - base.left, y: rb.top - base.top + rb.height * 0.3 }
        const lane = loopLane(a, b, Math.max(a.x, b.x), 1)
        linkEnds.push({ id: `${id}-a`, ...a }, { id: `${id}-b`, ...b })
        return [{
          id, from: link.a, to: link.b, offline, d: tray(a, b, lane),
          mid: { x: lane, y: (a.y + b.y) / 2 }, ...ports,
        }]
      }
      const [l, r] = ra.left < rb.left ? [ra, rb] : [rb, ra]
      const a = { x: l.right + 4 - base.left, y: l.top - base.top + l.height / 2 }
      const b = { x: r.left - 4 - base.left, y: r.top - base.top + r.height * 0.3 }
      // Between columns: on the left card's tray lane when it has one (a core switch), else halfway.
      const leftId = ra.left < rb.left ? link.a : link.b
      const lane = laneOf.get(leftId) ?? (a.x + b.x) / 2
      linkEnds.push({ id: `${id}-a`, ...a }, { id: `${id}-b`, ...b })
      return [{ id, from: link.a, to: link.b, offline, d: tray(a, b, lane), mid: { x: lane, y: (a.y + b.y) / 2 }, ...ports }]
    })

    // A placed card (the PBX) wired to the switch port its cable was found on (the MAC tables).
    const placedEnds: Point[] = []
    const toPlaced = PLACED.flatMap((dev): Wire[] => {
      // the PBX: the port its cable was found on (MAC tables)
      const link = dev.kind === 'pbx' ? pbx?.link
        : dev.cabledTo ? { switch_id: dev.cabledTo.switch, switch: nameOf(dev.cabledTo.switch), port: 0, port_name: `ports ${dev.cabledTo.ports}` } : null
      const id = placedId(dev)
      const rs = link ? nodes.current.get(link.switch_id)?.getBoundingClientRect() : undefined
      const rd = nodes.current.get(id)?.getBoundingClientRect()
      if (!link || !rs || !rd) return []
      const offline = (dev.kind === 'pbx' && pbx?.state === 'down') || all.find((x) => x.id === link.switch_id)?.status === 'offline'
      const label = `${link.switch} ${link.port_name} ⇄ ${dev.label}`
      const ports = short(link.port_name)
      if (Math.abs(rs.left - rd.left) < 40) {
        const a = { x: rs.right + 4 - base.left, y: rs.top - base.top + rs.height * 0.7 }
        const b = { x: rd.right + 4 - base.left, y: rd.top - base.top + rd.height / 2 }
        const lane = loopLane(a, b, Math.max(a.x, b.x), 1)
        placedEnds.push({ id: `${id}-a`, ...a }, { id: `${id}-b`, ...b })
        return [{ id: `${link.switch_id}-${id}`, from: link.switch_id, to: id, offline, d: tray(a, b, lane), mid: { x: lane, y: (a.y + b.y) / 2 }, label, ports }]
      }
      const [l, r] = rs.left < rd.left ? [rs, rd] : [rd, rs]
      const a = { x: l.right + 4 - base.left, y: l.top - base.top + l.height / 2 }
      const b = { x: r.left - 4 - base.left, y: r.top - base.top + r.height / 2 }
      const lane = (a.x + b.x) / 2
      placedEnds.push({ id: `${id}-a`, ...a }, { id: `${id}-b`, ...b })
      return [{ id: `${link.switch_id}-${id}`, from: link.switch_id, to: id, offline, d: tray(a, b, lane), mid: { x: lane, y: (a.y + b.y) / 2 }, label, ports }]
    })

    setWires([...toAccess, ...toEdge, ...toPeers, ...toCascade, ...toLinks, ...toPlaced])
    setAnchors([
      ...peerEnds,
      ...placedEnds,
      ...linkEnds,
      ...cascadeEnds,
      ...edgeParents.flatMap((id) => {
        const p = at(id, 'right', undefined, 4)
        return p ? [{ id: `${id}-r`, ...p }] : []
      }),
      ...srvs.flatMap((s) => {
        const l = access.length ? at(s.id, 'left', undefined, 4) : null
        return l ? [{ id: `${s.id}-l`, ...l }] : []
      }),
      ...access.flatMap((sw) => {
        const p = at(sw.id, 'left', undefined, 4)
        return p ? [{ id: `${sw.id}-l`, ...p }] : []
      }),
    ])
  }, [showAccessLayer, coreSwitches, links, live, serversLive, pbx]) // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    measure()
    const ro = new ResizeObserver(() => measure())
    if (wrapRef.current) ro.observe(wrapRef.current)
    document.fonts.ready.then(measure)
    return () => ro.disconnect()
  }, [measure])

  // Redraw wires when live status or the access points beside the cards change the layout.
  useLayoutEffect(measure, [measure, coreSwitches, aps, problemsOnly, showAps, foundAp])

  const renderAccess = (sw: CoreSwitch): ReactNode => {
    const card = <EdgeCard key={sw.id} sw={sw} live={live.get(sw.id)} active={focus === sw.id} found={found?.switch_id === sw.id} dimmed={dim(sw.id)} nodeRef={register(sw.id)} onHover={setHover} />
    const kids = cascadesOf(sw.id).filter((k) => shown(k.id))
    const switchAps = apsOf(sw.id)
    // A switch's own access points sit directly under its card, so they stay beside it however long its chain is.
    const self = switchAps.length ? (
      <div key={sw.id} className="edge-self">
        {card}
        <ApGroup aps={switchAps} foundAp={foundAp} dimmed={dim(sw.id)} />
      </div>
    ) : (
      card
    )
    if (!kids.length) return self
    return (
      <div key={sw.id} className="edge-row">
        {self}
        <div className="edge-kids">{kids.map(renderAccess)}</div>
      </div>
    )
  }

  // The traced path: the focused switch and every uplink above it, up to the core. A pinned search hit also dims
  // the cards off the path; a hover only lights the wires.
  const pathOf = (id: string) => {
    const ids = [id]
    for (let up = coreSwitches.find((s) => s.id === id)?.uplinksTo?.[0]; up && !ids.includes(up); ) {
      ids.push(up)
      up = coreSwitches.find((s) => s.id === up)?.uplinksTo?.[0]
    }
    return ids
  }
  const pairKey = (a: string, b: string) => [a, b].sort().join('|')
  const path = focus ? pathOf(focus) : []
  const pathPairs = new Set(path.slice(1).map((up, i) => pairKey(path[i], up)))
  const pinned = found?.switch_id ? new Set(pathOf(found.switch_id)) : null
  const dim = (id: string) => pinned !== null && hover === null && !pinned.has(id)

  const wireClass = (w: Wire) => {
    const onPath = pathPairs.has(pairKey(w.from, w.to))
    const lit = focus !== null && (onPath || w.from === focus || w.to === focus)
    return ['wire', w.offline && 'offline', lit && 'lit', onPath && 'path', w.load && `load-${w.load}`, focus && !lit && 'faded'].filter(Boolean).join(' ')
  }
  // The ports on a traced path, and on a hovered server's cables (or a hovered switch's cables to the servers).
  const pathLabels = wires.filter((w) => w.ports && w.mid && (pathPairs.has(pairKey(w.from, w.to)) || ((w.to.startsWith('rack-server-') || w.to.startsWith('placed-')) && (w.to === focus || w.from === focus))))

  // "Problems only": switches down or warning, and the switches on their way up to the core.
  const problems = coreSwitches.filter((s) => {
    const st = switchState(live.get(s.id), aps.filter((a) => a.switch_id === s.id)).state
    return st === 'down' || st === 'warn'
  })
  const visible = problemsOnly ? new Set(problems.flatMap((s) => pathOf(s.id))) : null
  const shown = (id: string) => visible === null || visible.has(id)
  const shownEdges = edgeSwitches.filter((s) => shown(s.id))

  return (
    <section className={edgeSwitches.length ? 'panel topology with-access' : 'panel topology'} ref={wrapRef}>
      <div className="topo-glow" />
      {showAccessLayer && <TopologySearch onPick={pick} />}
      {showAccessLayer && (
        <div className="topo-tools" data-no-export>
          <button className="topo-toggle" disabled={exporting} onClick={() => exportMap(downloadMap)} title="Download the map as shown, as a PNG picture">
            {exporting ? 'Saving…' : 'Save image'}
          </button>
          <button className="topo-toggle" disabled={exporting} onClick={() => exportMap(printMap)} title="Print the map on a landscape page, or choose “Save as PDF” in the print dialog">
            Print / PDF
          </button>
          <button className={problemsOnly ? 'topo-toggle on' : 'topo-toggle'} aria-pressed={problemsOnly} onClick={() => setProblemsOnly((v) => !v)}
            title="Show only switches that are down or warning, and their way up to the core">
            <i className={problems.length ? 'bad' : ''} />
            Problems only{problems.length ? ` · ${problems.length}` : ''}
          </button>
          <button className={showAps ? 'topo-toggle on' : 'topo-toggle'} aria-pressed={showAps} onClick={toggleAps}
            title={showAps ? 'Hide the access points (search still finds them)' : 'Show every access point under its switch'}>
            {showAps ? 'Hide APs' : `Show APs · ${aps.length}`}
          </button>
          <span className="topo-legend" title="Uplinks coloured by traffic: the busier direction, as a share of the link speed">
            <i className="mid" /> busy 50%+ <i className="high" /> 80%+
          </span>
        </div>
      )}
      <svg className="wires">
        {wires.map((w) => (
          <g key={w.id}>
            <path d={w.d} className={wireClass(w)} />
            {/* A wider invisible stroke so the ports can be read by hovering a 1 px wire. */}
            {w.label && <path d={w.d} className="wire-hit"><title>{w.label}</title></path>}
          </g>
        ))}
        {pathLabels.map((w) => {
          const width = w.ports!.length * 6.4 + 14
          return (
            <g key={`${w.id}-ports`} className="wire-ports" transform={`translate(${w.mid!.x},${w.mid!.y})`}>
              <rect x={-width / 2} y={-9} width={width} height={18} rx={9} />
              <text>{w.ports}</text>
              <title>{w.label}</title>
            </g>
          )
        })}
        {anchors.map((p) => (
          <circle key={p.id} cx={p.x} cy={p.y} r={3} className="anchor" />
        ))}
        {lags.map((l) => {
          const lit = hover === l.a || hover === l.b
          return (
            <g key={l.id} className={lit ? 'lag lit' : 'lag'}>
              <path d={l.d} className="lag-outer" />
              <path d={l.d} className="lag-inner" />
              <text x={l.label.x} y={l.label.y} className="lag-label">LAG</text>
            </g>
          )
        })}
      </svg>

      <div className="topo-col servers-col">
        {torSwitches.length > 0 && (
          <>
            <h2 className="eyebrow">Server access</h2>
            <div className="access-list">
              {torSwitches.map((sw) => (
                <SwitchCard key={sw.id} sw={sw} live={live.get(sw.id)} active={focus === sw.id} found={found?.switch_id === sw.id} dimmed={dim(sw.id)} nodeRef={register(sw.id)} onHover={setHover} />
              ))}
            </div>
          </>
        )}
        <h2 className="eyebrow">Servers</h2>
        <div className="srv-list">
          {RACK_SERVERS.map((s) => (
            <RackServerCard key={s.id} server={s} live={serverLive(s)} dimmed={dim(s.id)} nodeRef={register(s.id)} onHover={setHover} />
          ))}
        </div>
      </div>

      <div className="topo-col switches-col">
        {olts.length > 0 && (
          <>
            <h2 className="eyebrow">OLTs</h2>
            {olts.map((sw) => (
              <SwitchCard key={sw.id} sw={sw} live={live.get(sw.id)} active={focus === sw.id} found={found?.switch_id === sw.id} dimmed={dim(sw.id)} nodeRef={register(sw.id)} onHover={setHover} />
            ))}
            <h2 className="eyebrow later">Core Switches</h2>
          </>
        )}
        {olts.length === 0 && <h2 className="eyebrow">Core Switches</h2>}
        {rightSwitches.map((sw) => {
          const card = <SwitchCard key={sw.id} sw={sw} live={live.get(sw.id)} active={focus === sw.id} found={found?.switch_id === sw.id} dimmed={dim(sw.id)} nodeRef={register(sw.id)} onHover={setHover} downlinks={uplinkCount(sw.id)} />
          const switchAps = apsOf(sw.id)
          const placed = placedAfter(sw.id).map((d) => <PlacedCard key={d.label} device={d} pbx={d.kind === 'pbx' ? pbx : null} dimmed={pinned !== null && hover === null} nodeRef={register(placedId(d))} onHover={setHover} />)
          const withAps = !switchAps.length ? card : (
            <div key={sw.id} className="core-with-aps">
              {card}
              <ApGroup aps={switchAps} foundAp={foundAp} dimmed={dim(sw.id)} />
            </div>
          )
          return placed.length ? <Fragment key={sw.id}>{withAps}{placed}</Fragment> : withAps
        })}
      </div>

      {edgeSwitches.length > 0 && (
        <div className="topo-col edge-col">
          <h2 className="eyebrow">Access switches · {problemsOnly ? `${shownEdges.length} of ${edgeSwitches.length}` : edgeSwitches.length}</h2>
          {shownEdges.map(renderAccess)}
          {problemsOnly && shownEdges.length === 0 && <p className="topo-none">No problems: every access switch is healthy.</p>}
        </div>
      )}
    </section>
  )
}

const AP_VIA = { lldp: 'seen by LLDP', 'mac-table': "found in the switch's MAC table", 'ap-report': 'reported by the AP to the controller', manual: 'assigned by hand (no switch reports it)' }

/** Name tags of the access points plugged into one switch, joined to it by a connector line. */
/** A switch's APs: faded with their switch when it is off a traced path, and beside a found AP, its neighbours too. */
function ApGroup({ aps, foundAp, dimmed }: { aps: ApPlacement[]; foundAp: string | null; dimmed: boolean }) {
  return (
    <div className="ap-group" aria-label={`${aps.length} access point${aps.length === 1 ? '' : 's'}`}>
      {aps.map((a) => (
        <span
          key={a.mac}
          className={['ap-chip', !a.online && 'off', a.name === foundAp && 'found', (dimmed || (foundAp !== null && a.name !== foundAp)) && 'dimmed'].filter(Boolean).join(' ')}
          title={`${a.name} · ${a.model}${a.port !== null ? ` · port ${a.port}` : ''} · ${AP_VIA[a.via]}${a.online ? '' : ' · offline on the controller'}`}
        >
          <i />
          {a.name}
        </span>
      ))}
    </div>
  )
}

/** A rack device shown as its own card in the core column, below a switch (the PBX): the size of a
 * switch card, with no wires. It opens its details. */
function PlacedCard({ device: d, pbx, dimmed, nodeRef, onHover }: { device: RackDevice; pbx: PbxSummary | null; dimmed: boolean } & HoverProps) {
  const ip = d.note?.match(/\d+\.\d+\.\d+\.\d+/)?.[0]
  const live = pbx && pbx.state !== 'off' ? PBX_STATE[pbx.state] : null
  const sub = live && pbx
    ? pbx.state === 'ok' ? `TRUNK OK · ${pbx.online} OF ${pbx.total} ONLINE` : pbx.state === 'trunk' ? `TRUNK DOWN · ${pbx.trunks_down.join(', ')}` : live.text.toUpperCase()
    : `${d.kind === 'pbx' ? 'PHONE SYSTEM' : KIND_LABEL[d.kind].toUpperCase()}${ip ? ` · ${ip}` : ''}`
  const about = pbx && live ? `\nLive: ${live.text}${pbx.calls ? ` · ${pbx.calls} calls now` : ''}${pbx.error ? ` · ${pbx.error}` : ''}` : ''
  const cable = pbx?.link ? `\nCable: ${pbx.link.switch} ${pbx.link.port_name}` : ''
  return (
    <article className={['sw-card placed', live?.cls, dimmed && 'dimmed'].filter(Boolean).join(' ')} onClick={() => navigate(d.page ?? `/rack/${encodeURIComponent(d.label)}`)}
      ref={nodeRef} onMouseEnter={() => onHover(placedId(d))} onMouseLeave={() => onHover(null)}
      title={`${d.label}${d.note ? ` · ${d.note}` : ''}${about}${cable}`}>
      <span className="sw-icon">{d.kind === 'pbx' ? <HandsetIcon /> : <ServerIcon />}</span>
      <div className="sw-body">
        <div className="sw-name">{live && pbx?.state !== 'unread' && <i className={`live-dot ${pbx?.state === 'ok' ? 'ok' : 'crit'}`} />}{d.label}</div>
        <div className="sub">{sub}</div>
      </div>
    </article>
  )
}

const PBX_STATE: Record<Exclude<PbxSummary['state'], 'off'>, { cls: string; text: string }> = {
  ok: { cls: 'online live', text: 'Trunk registered' },
  trunk: { cls: 'offline live', text: 'Trunk not registered' },
  down: { cls: 'offline', text: 'PBX not answering' },
  unread: { cls: '', text: 'Reading the PBX…' },
}

type HoverProps = { nodeRef: (el: HTMLElement | null) => void; onHover: (id: string | null) => void }

/** Green status dot only while the latest live poll worked; a live device that stops answering loses it. */
const liveClass = (live?: LiveDevice) => (live?.ok ? 'live' : '')
const VIA = {
  controller: 'reported by the UniFi controller',
  'snmp-lldp': "seen by the parent switch's LLDP",
  'mac-table': "found in the parent switch's MAC table",
}
const liveTitle = (live?: LiveDevice) => {
  if (!live) return ''
  if (!live.ok) return ` · Live poll failing: ${live.error}`
  const uplink = live.uplink_to && live.uplink_via ? `
Uplink on parent port ${live.uplink_port_name ?? live.uplink_port ?? '?'} (${VIA[live.uplink_via]})` : ''
  return ` · Live (${SOURCE_LABEL[live.source]})${uplink}`
}

/** A server or storage unit from the server rack, as a card the size of a switch card. It opens its portal page when
 * it has one, else its rack details. */
const SERVER_STATE: Record<ServerLive['status'], { cls: string; text: string }> = {
  ok: { cls: 'online live', text: 'Healthy' },
  warn: { cls: 'warning live', text: 'Degraded' },
  crit: { cls: 'offline live', text: 'Hardware fault' },
  off: { cls: 'offline', text: 'Powered off' },
  down: { cls: 'offline', text: 'Not answering' },
  unread: { cls: '', text: 'Reading…' },
}

function RackServerCard({ server, live, dimmed, nodeRef, onHover }: { server: RackServer; live?: ServerLive; dimmed: boolean } & HoverProps) {
  const d = server.device
  const where = d.size > 1 ? `U${d.u + d.size - 1}–${d.u}` : `U${d.u}`
  const state = live ? SERVER_STATE[live.status] : null
  const cables = live?.links.map((l) => `${l.nic} → ${l.switch} ${l.port_name}`).join('\n')
  return (
    <article
      className={['sw-card srv', state?.cls, dimmed && 'dimmed'].filter(Boolean).join(' ')}
      ref={nodeRef}
      onMouseEnter={() => onHover(server.id)}
      onMouseLeave={() => onHover(null)}
      onClick={() => navigate(d.link ? `/${d.link.type}/${d.link.id}` : `/rack/${encodeURIComponent(d.label)}`)}
      title={`${d.label}${d.note ? ` · ${d.note}` : ''} · server rack ${where}${live ? ` · Live: ${state!.text}${live.error ? ` · ${live.error}` : ''}` : ''}${cables ? `\n${cables}` : ''}`}
    >
      <span className="sw-icon"><ServerIcon size={15} /></span>
      <div className="sw-body">
        <div className="sw-name">{live && state?.cls.includes('live') && <i className={`live-dot ${live.status}`} />}{d.label}</div>
        <div className="sub">{state ? state.text : d.kind === 'storage' ? 'Storage' : 'Server'} · {where}</div>
      </div>
    </article>
  )
}
function EdgeCard({ sw, live, active, found, dimmed, nodeRef, onHover }: { sw: CoreSwitch; live?: LiveDevice; active: boolean; found: boolean; dimmed: boolean } & HoverProps) {
  return (
    <article
      className={['edge-card', sw.status, liveClass(live), active && 'active', found && 'found', dimmed && 'dimmed'].filter(Boolean).join(' ')}
      ref={nodeRef}
      onMouseEnter={() => onHover(sw.id)}
      onMouseLeave={() => onHover(null)}
      onClick={() => navigate(`/switch/${sw.id}`)}
      title={`${sw.model} · ${sw.rack} · ${sw.ip}${liveTitle(live)}`}
    >
      <i className="edge-dot" />
      <span className="edge-name">{sw.deviceType === 'olt' && <b className="edge-tag">OLT</b>}{sw.name}</span>
      <span className="edge-ip">{sw.status === 'offline' ? 'offline' : sw.ip}</span>
    </article>
  )
}

function SwitchCard({ sw, live, active, found, dimmed, nodeRef, onHover, downlinks = 0 }: { sw: CoreSwitch; live?: LiveDevice; active: boolean; found: boolean; dimmed: boolean; downlinks?: number } & HoverProps) {
  const firewall = sw.deviceType === 'firewall'
  const cls = ['sw-card', sw.status, sw.uplink && 'uplink', firewall && 'firewall', liveClass(live), active && 'active', found && 'found', dimmed && 'dimmed'].filter(Boolean).join(' ')
  return (
    <article
      className={cls}
      ref={nodeRef}
      onMouseEnter={() => onHover(sw.id)}
      onMouseLeave={() => onHover(null)}
      onClick={() => navigate(`/switch/${sw.id}`)}
      title={`${sw.model} · ${sw.rack} · ${sw.ip}${downlinks ? ` · ${downlinks} access switches` : ''}${liveTitle(live)}`}
    >
      <span className="sw-icon">{firewall ? <ShieldIcon /> : <SwitchIcon />}</span>
      <div className="sw-body">
        <div className="sw-name">{live?.ok && <i className="live-dot" />}{sw.name}</div>
        <div className="sub">
          {sw.status === 'offline' ? 'OFFLINE' : `${sw.gbps.toFixed(1)} GBPS`} <Signal value={sw.signal} />
        </div>
      </div>
      <span className="sw-badge" title="Active alerts">
        <i />
        {sw.alerts}
      </span>
    </article>
  )
}

function Signal({ value, max = 7 }: { value: number; max?: number }) {
  return (
    <span className="signal">
      {Array.from({ length: max }, (_, i) => (
        <i key={i} className={i < value ? 'on' : ''} />
      ))}
    </span>
  )
}
