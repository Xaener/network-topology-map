import type { LiveLink } from './liveStore'

/** Cables the map knows but can't see live (one end isn't read, or the link isn't in any table it reads), drawn like
 * live links with `note` on hover. A live link between the same two switches takes over. An empty port is one not known. */
export const KNOWN_LINKS: (LiveLink & { note: string })[] = [
  { a: 'sw-10', a_port: 'xe48', b: 'sw-12', b_port: '', note: "Found in SRV-TOR-1's MAC table; STORAGE-SW isn't read, so its port isn't known" },
]
