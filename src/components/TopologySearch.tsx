import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { useNetworkSwitches } from '../networkView'
import { navigate } from '../useHashRoute'

export type SearchHit = {
  kind: 'switch' | 'server' | 'firewall' | 'ap' | 'client' | 'neighbour'
  name: string
  detail: string
  switch_id: string | null
  port: number | null
  via_ap: string | null
  note: string
}

const KIND_LABEL: Record<SearchHit['kind'], string> = {
  switch: 'Switch',
  server: 'Server',
  firewall: 'Firewall',
  ap: 'AP',
  client: 'Client',
  neighbour: 'Device',
}

/** "Where is it plugged in?": search switches, APs, clients and neighbours; picking a hit shows it on the map. */
export default function TopologySearch({ onPick }: { onPick: (hit: SearchHit | null) => void }) {
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<SearchHit[]>([])
  const [state, setState] = useState<'idle' | 'searching' | 'done' | 'error'>('idle')
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<SearchHit | null>(null) // the answer card stays after the list closes
  const box = useRef<HTMLDivElement>(null)
  const { coreSwitches } = useNetworkSwitches()
  const switchName = (id: string) => coreSwitches.find((s) => s.id === id)?.name ?? id
  // The chain of switches from the one it is on up to the core (as the map traces it).
  const routeOf = (id: string) => {
    const ids = [id]
    for (let up = coreSwitches.find((s) => s.id === id)?.uplinksTo?.[0]; up && !ids.includes(up); ) {
      ids.push(up)
      up = coreSwitches.find((s) => s.id === up)?.uplinksTo?.[0]
    }
    return ids.map(switchName)
  }

  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) return
    let current = true
    const t = setTimeout(() => {
      setState('searching')
      api
        .get<{ hits: SearchHit[] }>(`/api/live/search?q=${encodeURIComponent(q)}`)
        .then((res) => current && (setHits(res.hits), setState('done')))
        .catch(() => current && (setHits([]), setState('error')))
    }, 300)
    return () => {
      current = false
      clearTimeout(t)
    }
  }, [query])

  // Close the list when clicking elsewhere on the page.
  useEffect(() => {
    const away = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', away)
    return () => document.removeEventListener('mousedown', away)
  }, [])

  const clear = () => {
    setQuery('')
    setHits([])
    setState('idle')
    setPicked(null)
    onPick(null)
  }
  const short = query.trim().length < 2

  return (
    <div className="topo-search" ref={box} data-no-export>
      <input
        value={query}
        placeholder="Where is it connected? Name, IP or MAC…"
        aria-label="Search devices, access points and clients"
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
          setPicked(null)
          if (e.target.value.trim().length < 2) onPick(null)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => e.key === 'Escape' && (clear(), setOpen(false))}
      />
      {query && (
        <button className="topo-search-clear" aria-label="Clear search" onClick={clear}>
          ×
        </button>
      )}
      {open && !short && (
        <div className="topo-search-results" role="listbox">
          {state === 'searching' && hits.length === 0 && <p className="ts-empty">Searching…</p>}
          {state === 'error' && <p className="ts-empty">Search failed: the portal did not answer. Try again.</p>}
          {state === 'done' && hits.length === 0 && <p className="ts-empty">Nothing found for “{query.trim()}”.</p>}
          {hits.map((h, i) => (
            <button
              key={`${h.kind}-${h.name}-${i}`}
              role="option"
              aria-selected={false}
              className={h.switch_id ? 'ts-hit' : 'ts-hit off-map'}
              onClick={() => {
                onPick(h)
                setPicked(h)
                setOpen(false)
              }}
              title={h.switch_id ? 'Show on the map' : 'Not on a live switch, so not on the map'}
            >
              <span className={`ts-kind ${h.kind}`}>{KIND_LABEL[h.kind]}</span>
              <span className="ts-main">
                <b>{h.name}</b>
                <small>{h.detail}</small>
              </span>
              <span className="ts-note">{h.note}</span>
            </button>
          ))}
        </div>
      )}
      {picked && !open && (
        <div className="ts-answer" role="status">
          <div className="ts-answer-head">
            <span className={`ts-kind ${picked.kind}`}>{KIND_LABEL[picked.kind]}</span>
            <span className="ts-main">
              <b>{picked.name}</b>
              <small>{picked.detail}</small>
            </span>
          </div>
          {picked.switch_id ? (
            <dl className="ts-where">
              <dt>Switch</dt>
              <dd>{switchName(picked.switch_id)}</dd>
              <dt>{picked.via_ap ? 'Access point' : 'Port'}</dt>
              <dd>{picked.via_ap ?? (picked.port != null ? picked.port : 'not known')}</dd>
              {routeOf(picked.switch_id).length > 1 && (
                <>
                  <dt>Route</dt>
                  <dd className="ts-route">{routeOf(picked.switch_id).join(' → ')}</dd>
                </>
              )}
            </dl>
          ) : (
            <p className="ts-where-none">{picked.via_ap ? `Wi-Fi via AP ${picked.via_ap} (its switch isn't live)` : 'Not on a live switch'}</p>
          )}
          <p className="ts-answer-note">{picked.note}</p>
          {picked.switch_id && (
            <button
              className="ghost-btn"
              onClick={() => navigate(picked.port != null ? `/switch/${picked.switch_id}/port/${picked.port}` : `/switch/${picked.switch_id}`)}
            >
              {picked.port != null ? 'Open port' : 'Open switch'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
